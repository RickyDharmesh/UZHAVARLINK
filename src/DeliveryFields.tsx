import type { DeliveryDetails } from "./api";
import { useMarket } from "./ui";
export function DeliveryFields({value,onChange}: {value:DeliveryDetails;onChange:(value:DeliveryDetails)=>void}) {
  const {t}=useMarket();
  return <fieldset className="form-stack">
    <legend>{t("Delivery details", "விநியோக விவரங்கள்")}</legend>
    <label>{t("Full delivery address", "முழு விநியோக முகவரி")}
      <textarea className="form-control" required minLength={10} maxLength={500} rows={3}
        placeholder={t("House, street, village or city, district and PIN code", "வீடு, தெரு, ஊர், மாவட்டம் மற்றும் அஞ்சல் குறியீடு")}
        value={value.address} onChange={e=>onChange({...value,address:e.target.value})}/>
    </label>
    <label>{t("Customer phone number", "வாடிக்கையாளர் கைபேசி எண்")}
      <input className="form-control" type="tel" inputMode="numeric" autoComplete="tel-national"
        required pattern="[6-9][0-9]{9}" maxLength={10} value={value.phone}
        onChange={e=>onChange({...value,phone:e.target.value.replace(/[^0-9]/g,"").slice(0,10)})}/>
    </label>
    <small>{t("The farmer will transport the goods to this address. Delivery is included in the displayed total.", "விவசாயி இந்த முகவரிக்கு பொருட்களை கொண்டு வருவார். காட்டப்படும் தொகையில் விநியோகம் அடங்கும்.")}</small>
  </fieldset>;
}
