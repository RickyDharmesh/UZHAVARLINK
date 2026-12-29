import type { Lang } from "./catalog";

export const riceVarieties: [string, string][] = [
  [
    "Ponni",
    "பொன்னி"
  ],
  [
    "Sona Masoori",
    "சோனா மசூரி"
  ],
  [
    "Seeraga Samba",
    "சீரக சம்பா"
  ],
  [
    "Mappillai Samba",
    "மாப்பிள்ளை சம்பா"
  ],
  [
    "Kichili Samba",
    "கிச்சிலி சம்பா"
  ],
  [
    "Thooyamalli",
    "தூயமல்லி"
  ],
  [
    "Karuppu Kavuni",
    "கருப்பு கவுனி"
  ],
  [
    "Sivappu Kavuni",
    "சிவப்பு கவுனி"
  ],
  [
    "Kattuyanam",
    "காட்டுயானம்"
  ],
  [
    "Kullakar",
    "குள்ளக்கார்"
  ],
  [
    "Karunguruvai",
    "கருங்குறுவை"
  ],
  [
    "Poongar",
    "பூங்கார்"
  ],
  [
    "Iluppai Poo Samba",
    "இலுப்பைப்பூ சம்பா"
  ],
  [
    "Thanga Samba",
    "தங்க சம்பா"
  ],
  [
    "Vadan Samba",
    "வாடன் சம்பா"
  ],
  [
    "Salem Sanna",
    "சேலம் சன்னா"
  ],
  [
    "Bhavani",
    "பவானி"
  ],
  [
    "Kuzhiyadichan",
    "குழியடிச்சான்"
  ],
  [
    "Kalanamak",
    "காலா நமக்"
  ],
  [
    "Navara",
    "நவரா"
  ],
  [
    "Basmati",
    "பாஸ்மதி"
  ],
  [
    "Garudan Samba",
    "கருடன் சம்பா"
  ],
  [
    "Kaivara Samba",
    "கைவார சம்பா"
  ],
  [
    "Kothamalli Samba",
    "கொத்தமல்லி சம்பா"
  ],
  [
    "Milagu Samba",
    "மிளகு சம்பா"
  ],
  [
    "Sornamasuri",
    "சொர்ண மசூரி"
  ],
  [
    "Sornavari",
    "சொர்ணவாரி"
  ],
  [
    "Neelan Samba",
    "நீலன் சம்பா"
  ],
  [
    "Kallundai",
    "கல்லுண்டை"
  ],
  [
    "Vaasanai Seeraga Samba",
    "வாசனை சீரக சம்பா"
  ],
  [
    "Kuruvaikalanchiyam",
    "குறுவைக்களஞ்சியம்"
  ],
  [
    "Kottarasamba",
    "கொட்டார சம்பா"
  ],
  [
    "Arupatham Kuruvai",
    "அறுபதாம் குறுவை"
  ],
  [
    "Annamazhagi",
    "அன்னமழகி"
  ],
  [
    "Sembala",
    "செம்பாலா"
  ],
  [
    "Koomvalai",
    "கூம்வாளை"
  ],
  [
    "Vellai Kavuni",
    "வெள்ளை கவுனி"
  ],
  [
    "Vellai Ponni",
    "வெள்ளை பொன்னி"
  ],
  [
    "Rathasali",
    "ரத்தசாலி"
  ],
  [
    "Kudaivazhai",
    "குடைவாழை"
  ]
];
export function riceVarietyName(value: string, lang: Lang) {
  const match = riceVarieties.find(([en, ta]) => en.toLowerCase() === value.toLowerCase() || ta === value);
  return match ? match[lang === "ta" ? 1 : 0] : value;
}
