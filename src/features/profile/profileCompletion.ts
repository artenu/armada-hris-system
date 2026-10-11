// V17.37 profile completion (LegacyHome.tsx:5964-5967 and the address editor
// progress at 1355-1361): nine required personal fields plus the KTP and
// domicile addresses (domicile follows KTP when blank or marked the same).
type Values = Record<string, unknown>;
const REQUIRED_FIELDS = ["personal_email", "mobile_phone", "birth_place", "birth_date", "gender", "marital_status", "id_number", "emergency_contact_name", "emergency_contact_phone"];
const ADDRESS_FIELDS = ["street_address", "province_code", "city_code", "district_code", "village_code", "postal_code"];
const filled = (value: unknown) => Boolean(String(value ?? "").trim());

export function addressProgress(ktp: Values | undefined, domicile: Values | undefined) {
  const k = ktp ?? {}, d = domicile ?? {};
  const residence = d.same_as_ktp || ADDRESS_FIELDS.every(field => !filled(d[field])) ? k : d;
  const count = [k, residence].reduce((total, address) => total + ADDRESS_FIELDS.filter(field => filled(address[field])).length, 0);
  return Math.round((count / (ADDRESS_FIELDS.length * 2)) * 100);
}

export function profileCompletion(employee: Values, ktp?: Values, domicile?: Values) {
  const completed = REQUIRED_FIELDS.filter(field => filled(employee[field])).length;
  const invalidNik = employee.id_number && !/^\d{16}$/.test(String(employee.id_number)) ? 1 : 0;
  return Math.min(100, Math.round(((completed - invalidNik + addressProgress(ktp, domicile) / 100) / (REQUIRED_FIELDS.length + 1)) * 100));
}

/** The dashboard banner shows while the profile is editable (V17 LegacyHome.tsx:2524). */
export const profileSubmitBannerVisible = (status: string | null | undefined) => status === "draft" || status === "revision_requested";
