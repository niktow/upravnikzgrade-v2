export interface AdminMenuItem {
  label: string;
  path: string;
}

export interface AdminMenuGroup {
  groupLabel: string;
  items: AdminMenuItem[];
}

export interface AdminResourceItem {
  label: string;
  path: string;
}

export const adminMenuGroups: AdminMenuGroup[] = [
  {
    groupLabel: "Pregled",
    items: [
      { label: "Kontrolna tabla", path: "/admin" },
    ],
  },
  {
    groupLabel: "Upravljanje zajednicama",
    items: [
      { label: "Stambene zajednice", path: "/admin/stambene-zajednice" },
      { label: "Vlasnici", path: "/admin/vlasnici" },
      { label: "Jedinice", path: "/admin/jedinice" },
    ],
  },
  {
    groupLabel: "Finansije",
    items: [
      { label: "Troškovi održavanja", path: "/admin/troskovi" },
      { label: "Kartice stanova", path: "/admin/kartice-stanova" },
      { label: "Ugovori", path: "/admin/ugovori" },
      { label: "Bankovni računi", path: "/admin/bankovni-racuni" },
      { label: "Pristigli računi", path: "/admin/pristigli-racuni" },
      { label: "Transakcije", path: "/admin/transakcije" },
      { label: "Uvoz izvoda", path: "/admin/uvoz-izvoda" },
      { label: "Ručni unos izvoda", path: "/admin/rucni-unos-izvoda" },
      { label: "Cenovnik", path: "/admin/cenovnik" },
      { label: "Generiši račune", path: "/admin/generisi-racune" },
      { label: "Izdati računi", path: "/admin/izdati-racuni" },
    ],
  },
  {
    groupLabel: "Šifarnici",
    items: [
      { label: "Dobavljači", path: "/admin/dobavljaci" },
    ],
  },
  {
    groupLabel: "Komunikacija",
    items: [
      { label: "Oglasi", path: "/admin/oglasi" },
    ],
  },
  {
    groupLabel: "Zakonske obaveze",
    items: [
      { label: "Inspekcije", path: "/admin/inspekcije" },
      { label: "Skupštine", path: "/admin/skupstine" },
    ],
  },
  {
    groupLabel: "Dokumentacija",
    items: [
      { label: "Dokumenti", path: "/admin/dokumenti" },
      { label: "Memorandum", path: "/admin/memorandum" },
    ],
  },
  {
    groupLabel: "Izvestaji",
    items: [
      { label: "Reporting", path: "/admin/reporting" },
    ],
  },
];

export const adminResourceItems: AdminResourceItem[] = [
  { label: "Stambene zajednice", path: "stambene-zajednice" },
  { label: "Vlasnici", path: "vlasnici" },
  { label: "Jedinice", path: "jedinice" },
  { label: "Troškovi održavanja", path: "troskovi" },
  { label: "Kartice stanova", path: "kartice-stanova" },
  { label: "Ugovori", path: "ugovori" },
  { label: "Bankovni računi", path: "bankovni-racuni" },
  { label: "Pristigli računi", path: "pristigli-racuni" },
  { label: "Transakcije", path: "transakcije" },
  { label: "Cenovnik", path: "cenovnik" },
  { label: "Dobavljači", path: "dobavljaci" },
  { label: "Oglasi", path: "oglasi" },
  { label: "Inspekcije", path: "inspekcije" },
  { label: "Skupštine", path: "skupstine" },
  { label: "Dokumenti", path: "dokumenti" },
];
