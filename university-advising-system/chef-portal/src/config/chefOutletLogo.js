import friendsLogo from '../assets/images/friends.png';
import laromaLogo from '../assets/images/laroma.png';
import mulliriLogo from '../assets/images/mulliri.png';
import tbsLogo from '../assets/images/tbs.png';

const OUTLET_LOGOS = {
  friends: friendsLogo,
  laroma: laromaLogo,
  'l-aroma': laromaLogo,
  'l aroma': laromaLogo,
  "l'aroma": laromaLogo,
  "la aroma" : laromaLogo,
  mulliri: mulliriLogo,
  tbs: tbsLogo,
  'the bakery shop': tbsLogo,
};

export function getOutletLogo(outlet) {
  if (outlet?.logoUrl) return outlet.logoUrl;
  if (outlet?.logo) return outlet.logo;
  if (outlet?.imageUrl) return outlet.imageUrl;
  if (outlet?.image) return outlet.image;

  const key = String(outlet?.name || '').trim().toLowerCase();
  if (!key) return null;
  if (OUTLET_LOGOS[key]) return OUTLET_LOGOS[key];

  const matchedKey = Object.keys(OUTLET_LOGOS).find((k) => key.includes(k));
  return matchedKey ? OUTLET_LOGOS[matchedKey] : null;
}