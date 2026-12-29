import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { finishDemo, startPayment, type PaymentSession } from "./api";
import type { Interaction } from "./store";
import { ErrorLine, money, useAction, useMarket } from "./ui";

export function OrderPayment({ order, buyer }: { order: Interaction; buyer: boolean }) {
  const { t, lang, data, connection } = useMarket();
  const action = useAction();
  const [session, setSession] = useState<PaymentSession>();
  const total = money(order.total ?? order.price * order.qty);
  if (order.paymentStatus === "PAID") return (
    <section className="payment-section form-stack">
      <h2>{t("Payment", "பணம் செலுத்துதல்")}</h2>
      <div className="payment-receipt" role="status">
        <strong><CheckCircle2 size={19} /> {order.testPayment ? t("Test payment complete", "சோதனைப் பணம் செலுத்தப்பட்டது") : t("Paid", "பணம் செலுத்தப்பட்டது")} · {total}</strong>
        {order.testPayment && <p>{t("No money was charged.", "பணம் பிடிக்கப்படவில்லை.")}</p>}
        {order.paidAt && <p>{new Date(order.paidAt).toLocaleString(lang === "ta" ? "ta-IN" : "en-IN")}</p>}
        {order.paymentRef && <small>{order.paymentRef}</small>}
      </div>
    </section>
  );
  return (
    <section className="payment-section form-stack">
      <h2>{t("UPI payment", "UPI பணம் செலுத்துதல்")}</h2>
      {order.status === "cancelled" ? <p>{t("Order cancelled", "ஆர்டர் ரத்து செய்யப்பட்டது")}</p>
       : !["confirmed","preparing","ready","dispatched","delivered"].includes(order.status || "")
       ? <p>{t("Payment is available after the farmer confirms the order.", "விவசாயி உறுதி செய்த பின் பணம் செலுத்தலாம்.")}</p>
       : <>
          <strong>{t("Order total", "ஆர்டர் மொத்தம்")} · {total}</strong>
          <img src="/ricky-upi-qr.png" alt={t("Ricky UPI QR code", "ரிக்கியின் UPI QR குறியீடு")} style={{width: 260, maxWidth: "100%", border: "12px solid white", borderRadius: 12}} />
          {data.gateway === "mock" ? (
            <div className="payment-demo form-stack">
              <strong>{t("Presentation mode · simulated payment", "காட்சி முறை · மாதிரி பணப்பரிவர்த்தனை")}</strong>
              <p>{t("Do not scan or transfer money during this demonstration.", "இந்தக் காட்சியில் ஸ்கேன் செய்து பணம் அனுப்ப வேண்டாம்.")}</p>
              {buyer && (!session ? (
                <button className="btn btn-green" disabled={action.busy || connection !== "online"}
                  onClick={() => void action.run(async () => {
                    const result = await startPayment(order.apiId!, "upi");
                    if (result.provider !== "mock") throw new Error("Presentation mode is unavailable.");
                    setSession(result);
                  })}>{t("Start demo payment", "மாதிரி பணப்பரிவர்த்தனையைத் தொடங்கவும்")}</button>
              ) : (
                <button className="btn btn-green" disabled={action.busy}
                  onClick={() => void action.run(async () => {
                    await finishDemo(session.providerRef, "PAID");
                    setSession(undefined);
                  })}>{t("Simulate successful payment", "வெற்றிகரமான பணப்பரிவர்த்தனையை மாதிரியாக்கவும்")}</button>
              ))}
              <ErrorLine message={action.error} />
            </div>
          ) : <p>{t("Payments to this QR require manual bank verification.", "இந்த QR பணப்பரிவர்த்தனைக்கு வங்கி சரிபார்ப்பு தேவை.")}</p>}
        </>}
    </section>
  );
}
