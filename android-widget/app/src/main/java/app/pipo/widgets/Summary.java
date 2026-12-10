package app.pipo.widgets;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * The PIPO widget summary from GET /api/widget.
 * The server already formats every amount and date, so this class only reads text.
 */
final class Summary {

    static final class Bill {
        final String name;
        final String amountText;
        final String dueText;
        final boolean overdue;
        /** "2 of 3" for installments, otherwise null. */
        final String installment;

        Bill(String name, String amountText, String dueText, boolean overdue, String installment) {
            this.name = name;
            this.amountText = amountText;
            this.dueText = dueText;
            this.overdue = overdue;
            this.installment = installment;
        }

        /** "Phone (1 of 3)" or "Rent". */
        String title() {
            return installment == null ? name : name + " (" + installment + ")";
        }

        /** "Due in 2 days · ₱2,500.00". */
        String detail() {
            return dueText + " · " + amountText;
        }
    }

    final String headlineLabel;
    final String headlineText;
    final String openUrl;
    final String spentText;
    /** Budget used this month, 0–999; -1 when there is no budget this month. */
    final int percentUsed;
    final boolean overBudget;
    final boolean hideAmounts;
    final List<Bill> bills;

    private Summary(String headlineLabel, String headlineText, String openUrl, String spentText,
                    int percentUsed, boolean overBudget, boolean hideAmounts, List<Bill> bills) {
        this.headlineLabel = headlineLabel;
        this.headlineText = headlineText;
        this.openUrl = openUrl;
        this.spentText = spentText;
        this.percentUsed = percentUsed;
        this.overBudget = overBudget;
        this.hideAmounts = hideAmounts;
        this.bills = bills;
    }

    boolean hasBudget() {
        return percentUsed >= 0;
    }

    static Summary parse(String json) throws JSONException {
        JSONObject o = new JSONObject(json);
        if (o.optInt("v", 0) != 1) throw new JSONException("Unsupported summary version");
        JSONObject headline = o.getJSONObject("headline");
        JSONObject budget = o.optJSONObject("budget");
        JSONObject spent = o.optJSONObject("spent_month");

        List<Bill> bills = new ArrayList<>();
        JSONArray list = o.optJSONArray("bills");
        if (list != null) {
            for (int i = 0; i < list.length() && i < 3; i++) {
                JSONObject b = list.getJSONObject(i);
                bills.add(new Bill(
                        b.getString("name"),
                        b.getString("amount_text"),
                        b.getString("due_text"),
                        b.optBoolean("overdue", false),
                        text(b, "installment")));
            }
        }
        return new Summary(
                headline.getString("label"),
                headline.getString("text"),
                text(o, "open_url"),
                spent == null ? null : text(spent, "text"),
                budget == null ? -1 : Math.max(0, budget.optInt("percent_used", 0)),
                budget != null && budget.optBoolean("over", false),
                o.optBoolean("hide_amounts", false),
                Collections.unmodifiableList(bills));
    }

    /** A string field, or null when it is missing or JSON null (optString would return "null"). */
    private static String text(JSONObject o, String name) throws JSONException {
        return o.isNull(name) ? null : o.getString(name);
    }
}
