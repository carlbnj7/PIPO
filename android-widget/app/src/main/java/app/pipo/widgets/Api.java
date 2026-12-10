package app.pipo.widgets;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/** GET {PIPO}/api/widget with this phone's widget key. Read-only. */
final class Api {
    static final int OK = 0;
    static final int REMOVED = 1;
    static final int OFFLINE = 2;
    static final int ERROR = 3;

    static final class Result {
        final int kind;
        final String body;
        final String message;

        Result(int kind, String body, String message) {
            this.kind = kind;
            this.body = body;
            this.message = message;
        }
    }

    private static final int MAX_BYTES = 256 * 1024;

    private Api() {}

    static Result fetch(String baseUrl, String key) {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(baseUrl + "/api/widget");
            if (!"https".equals(url.getProtocol())) return new Result(ERROR, null, "PIPO must use https.");
            conn = (HttpURLConnection) url.openConnection();
            // Never follow redirects: the key must only ever go to the PIPO site you connected.
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(10_000);
            conn.setReadTimeout(10_000);
            conn.setUseCaches(false);
            conn.setRequestProperty("Authorization", "Bearer " + key);
            conn.setRequestProperty("Accept", "application/json");

            int code = conn.getResponseCode();
            if (code == 200) {
                String body = read(conn.getInputStream());
                Summary.parse(body); // check it before keeping it
                return new Result(OK, body, null);
            }
            String message = messageFrom(conn.getErrorStream());
            if (code == 401) return new Result(REMOVED, null, message);
            return new Result(ERROR, null, message != null ? message : "PIPO answered " + code + ".");
        } catch (JSONException e) {
            return new Result(ERROR, null, "PIPO sent something this app can't read. Update PIPO Widgets.");
        } catch (IOException e) {
            return new Result(OFFLINE, null, null);
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private static String messageFrom(InputStream in) {
        if (in == null) return null;
        try {
            JSONObject o = new JSONObject(read(in));
            return o.isNull("message") ? null : o.getString("message");
        } catch (IOException | JSONException e) {
            return null;
        }
    }

    private static String read(InputStream in) throws IOException {
        try (InputStream stream = in) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = stream.read(buf)) != -1) {
                out.write(buf, 0, n);
                if (out.size() > MAX_BYTES) throw new IOException("Answer too large");
            }
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        }
    }
}
