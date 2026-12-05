export const loadRazorpay = () => {
  return new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
};


/**
 * Opens Razorpay checkout for an order from the API ({ keyId, orderId,
 * amount, currency }) and verifies the payment on the server.
 * Resolves true when paid and verified, false when the window is closed.
 */
export const openCheckout = async (razorpay, api, description = "Event Registration Fee") => {
  const ok = await loadRazorpay();
  if (!ok) throw new Error("Failed to load Razorpay");
  return new Promise((resolve, reject) => {
    // eslint-disable-next-line no-undef
    const rz = new Razorpay({
      key: razorpay.keyId,
      amount: razorpay.amount,
      currency: razorpay.currency,
      order_id: razorpay.orderId,
      name: "CSE Events",
      description,
      handler: async (response) => {
        try {
          await api.post("/registrations/razorpay/verify", response);
          resolve(true);
        } catch (err) {
          reject(err);
        }
      },
      modal: { ondismiss: () => resolve(false) },
    });
    rz.open();
  });
};
