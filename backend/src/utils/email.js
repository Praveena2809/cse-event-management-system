import { getTransporter } from "../config/mailer.js";

export const sendEmail = async ({
  to,
  bcc,
  subject,
  text = "",
  html = "",
  attachments = [],
}) => {
  try {
    const transporter =
      getTransporter();

    const info =
      await transporter.sendMail({
        from:
          process.env.EMAIL_FROM,
        to,
        bcc,
        subject,
        text,
        html,
        attachments,
      });

    if (process.env.NODE_ENV !== "test") console.log("✅ Email sent:", info.messageId);

    return info;
  } catch (error) {
    console.error(
      "Email sending failed:",
      error.message
    );
  }
};