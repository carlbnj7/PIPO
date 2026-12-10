package app.pipo.widgets;

import java.io.UnsupportedEncodingException;
import java.net.URI;
import java.net.URISyntaxException;
import java.net.URLDecoder;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Reads what connects this app to PIPO: the link from PIPO → Widgets
 * (pipowidget://connect?url=https://…&key=pw_…) or a pasted key on its own.
 */
final class ConnectLink {
    static final Pattern KEY = Pattern.compile("pw_[0-9a-f]{64}");

    final String url;
    final String key;

    private ConnectLink(String url, String key) {
        this.url = url;
        this.key = key;
    }

    /** Returns null when the text is not a valid key or connect link. */
    static ConnectLink parse(String text, String defaultUrl) {
        if (text == null) return null;
        String t = text.trim();
        if (KEY.matcher(t).matches()) {
            String url = normalizeUrl(defaultUrl);
            return url == null ? null : new ConnectLink(url, t);
        }
        URI uri;
        try {
            uri = new URI(t);
        } catch (URISyntaxException e) {
            return null;
        }
        if (!"pipowidget".equalsIgnoreCase(uri.getScheme()) || !"connect".equalsIgnoreCase(uri.getHost())) return null;
        String query = uri.getRawQuery();
        if (query == null) return null;
        String url = null;
        String key = null;
        for (String part : query.split("&")) {
            int eq = part.indexOf('=');
            if (eq <= 0) continue;
            String name = decode(part.substring(0, eq));
            String value = decode(part.substring(eq + 1));
            if ("url".equals(name)) url = value;
            else if ("key".equals(name)) key = value;
        }
        if (key == null || !KEY.matcher(key).matches()) return null;
        String normalized = normalizeUrl(url);
        return normalized == null ? null : new ConnectLink(normalized, key);
    }

    /** "https://host[:port]" for an https site address with no path, query or login part; otherwise null. */
    static String normalizeUrl(String url) {
        if (url == null) return null;
        try {
            URI u = new URI(url.trim());
            if (!"https".equalsIgnoreCase(u.getScheme())) return null;
            if (u.getHost() == null || u.getRawUserInfo() != null || u.getRawQuery() != null || u.getRawFragment() != null) return null;
            String path = u.getRawPath();
            if (path != null && !path.isEmpty() && !"/".equals(path)) return null;
            int port = u.getPort();
            return "https://" + u.getHost().toLowerCase(Locale.ROOT) + (port > 0 && port != 443 ? ":" + port : "");
        } catch (URISyntaxException e) {
            return null;
        }
    }

    /** The host to show people, e.g. "pipo-nu.vercel.app". */
    static String host(String url) {
        try {
            String h = new URI(url).getHost();
            return h == null ? url : h;
        } catch (URISyntaxException e) {
            return url;
        }
    }

    private static String decode(String s) {
        try {
            return URLDecoder.decode(s, "UTF-8");
        } catch (UnsupportedEncodingException | IllegalArgumentException e) {
            return "";
        }
    }
}
