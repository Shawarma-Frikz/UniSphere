package com.unisphere.common.email;

import java.util.Objects;

public final class EmailTemplateRenderer {
    private static final String BRAND = "UniSphere";
    private static final String FOOTER = "UniSphere · University Operations";

    private EmailTemplateRenderer() {
    }

    public static RenderedEmail verificationCode(String code, int expiryMinutes) {
        String title = "Confirm your email";
        String intro = "Use this one-time code to verify your UniSphere account.";
        String expiry = "This code expires in " + expiryMinutes + " minutes.";
        String security = "If you did not create an account, you can safely ignore this email.";
        return codeEmail("Verify your email address", title, intro, code, expiry, security);
    }

    public static RenderedEmail passwordResetCode(String code, int expiryMinutes) {
        String title = "Reset your password";
        String intro = "Use this one-time code to securely reset your UniSphere password.";
        String expiry = "This code expires in " + expiryMinutes + " minutes.";
        String security = "If you did not request a password reset, ignore this email. Your password will remain unchanged.";
        return codeEmail("Password reset requested", title, intro, code, expiry, security);
    }

    public static RenderedEmail staffInvitation(String displayName, String role, String code,
            String invitationUrl, int expiryMinutes) {
        String title = "Your campus workspace is ready";
        String intro = "Hello " + displayName + ", a UniSphere Super Admin invited you to join as "
                + roleLabel(role) + ".";
        String expiry = "Your setup code expires in " + expiryMinutes + " minutes.";
        String security = "If you were not expecting this invitation, you can safely ignore this email.";
        String plain = intro + "\n\nSet your password: " + invitationUrl + "\n"
                + "One-time setup code: " + code + "\n\n" + expiry + "\n" + security;
        String content = paragraph(intro)
                + button("Set up your account", invitationUrl)
                + codeBlock(code)
                + paragraph(expiry)
                + securityNote(security);
        return new RenderedEmail(plain, wrap("You have been invited to UniSphere.", title, content));
    }

    public static RenderedEmail notification(String subject, String body) {
        String plain = subject + "\n\n" + body + "\n\n" + FOOTER;
        String content = paragraphWithLineBreaks(body);
        return new RenderedEmail(plain, wrap(subject, subject, content));
    }

    private static RenderedEmail codeEmail(String preheader, String title, String intro,
            String code, String expiry, String security) {
        String plain = intro + "\n\nYour one-time code: " + code + "\n"
                + expiry + "\n\n" + security;
        String content = paragraph(intro) + codeBlock(code) + paragraph(expiry) + securityNote(security);
        return new RenderedEmail(plain, wrap(preheader, title, content));
    }

    private static String wrap(String preheader, String title, String content) {
        return """
                <!doctype html>
                <html lang="en">
                <head>
                  <meta charset="utf-8">
                  <meta name="viewport" content="width=device-width, initial-scale=1">
                  <meta name="color-scheme" content="light">
                  <meta name="supported-color-schemes" content="light">
                  <title>%s</title>
                </head>
                <body style="margin:0;padding:0;background-color:#f3f0e7;color:#17272c;font-family:Arial,Helvetica,sans-serif;">
                  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">%s</div>
                  <table role="presentation" width="100%%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f3f0e7;">
                    <tr><td align="center" style="padding:36px 16px;">
                      <table role="presentation" width="100%%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;">
                        <tr><td style="padding:0 0 16px;">
                          <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                            <tr>
                              <td width="42" height="42" align="center" valign="middle" style="width:42px;height:42px;border-radius:12px;background-color:#176b68;color:#fffdf7;font-family:Georgia,serif;font-size:25px;font-weight:bold;">U</td>
                              <td style="padding-left:12px;">
                                <div style="color:#17272c;font-family:Georgia,'Times New Roman',serif;font-size:23px;font-weight:bold;line-height:1.1;">%s</div>
                                <div style="padding-top:4px;color:#687579;font-family:Arial,Helvetica,sans-serif;font-size:10px;font-weight:bold;letter-spacing:1.5px;text-transform:uppercase;">University Operations</div>
                              </td>
                            </tr>
                          </table>
                        </td></tr>
                        <tr><td style="overflow:hidden;border:1px solid #d8d3c7;border-radius:16px;background-color:#fffdf7;">
                          <div style="height:5px;background-color:#176b68;line-height:5px;font-size:5px;">&nbsp;</div>
                          <table role="presentation" width="100%%" cellspacing="0" cellpadding="0" border="0">
                            <tr><td style="padding:36px 36px 32px;">
                              <div style="padding-bottom:10px;color:#80601e;font-family:Arial,Helvetica,sans-serif;font-size:11px;font-weight:bold;letter-spacing:1.5px;text-transform:uppercase;">Campus operations</div>
                              <h1 style="margin:0 0 18px;color:#17272c;font-family:Georgia,'Times New Roman',serif;font-size:30px;font-weight:normal;line-height:1.2;">%s</h1>
                              %s
                            </td></tr>
                          </table>
                        </td></tr>
                        <tr><td align="center" style="padding:20px 12px 0;color:#687579;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.6;">
                          %s<br>
                          This is an automated message. Please do not reply.
                        </td></tr>
                      </table>
                    </td></tr>
                  </table>
                </body>
                </html>
                """.formatted(escape(title), escape(preheader), BRAND, escape(title), content, FOOTER);
    }

    private static String paragraph(String text) {
        return "<p style=\"margin:0 0 20px;color:#4b5c60;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.7;\">"
                + escape(text) + "</p>";
    }

    private static String paragraphWithLineBreaks(String text) {
        return "<p style=\"margin:0;color:#4b5c60;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.7;\">"
                + escape(text).replace("\r\n", "\n").replace("\r", "\n").replace("\n", "<br>")
                + "</p>";
    }

    private static String codeBlock(String code) {
        return """
                <div style="margin:24px 0;padding:20px 16px;border:1px solid #d8d3c7;border-radius:12px;background-color:#f3f0e7;text-align:center;">
                  <div style="padding-bottom:8px;color:#687579;font-family:Arial,Helvetica,sans-serif;font-size:10px;font-weight:bold;letter-spacing:1.5px;text-transform:uppercase;">One-time code</div>
                  <div style="color:#17272c;font-family:Georgia,'Times New Roman',serif;font-size:32px;font-weight:bold;letter-spacing:8px;line-height:1.3;">%s</div>
                </div>
                """.formatted(escape(code));
    }

    private static String button(String label, String url) {
        return """
                <p style="margin:24px 0;text-align:center;">
                  <a href="%s" style="display:inline-block;padding:13px 22px;border-radius:8px;background-color:#176b68;color:#fffdf7;font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:bold;text-decoration:none;">%s</a>
                </p>
                <p style="margin:0 0 20px;color:#687579;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.6;">If the button does not work, copy and paste this link into your browser:<br><span style="overflow-wrap:anywhere;color:#176b68;">%s</span></p>
                """.formatted(escape(url), escape(label), escape(url));
    }

    private static String securityNote(String text) {
        return "<div style=\"margin-top:22px;padding:14px 16px;border-left:3px solid #bd984f;background-color:#f7f3e8;color:#59676a;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.6;\">"
                + escape(text) + "</div>";
    }

    private static String roleLabel(String role) {
        return switch (role) {
            case "ADMIN" -> "Administrator";
            case "PROFESSOR" -> "Instructor";
            default -> role;
        };
    }

    private static String escape(String value) {
        Objects.requireNonNull(value, "Email template values must not be null");
        return value.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
                .replace("\"", "&quot;").replace("'", "&#39;");
    }

    public record RenderedEmail(String plainText, String html) {
        public RenderedEmail {
            Objects.requireNonNull(plainText);
            Objects.requireNonNull(html);
        }
    }
}
