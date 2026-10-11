export type ProfileAddress = { street_address: string | null; province_code: string | null; city_code: string | null;
  district_code: string | null; village_code: string | null; postal_code: string | null; same_as_ktp: boolean };

export const normalizeAddress = (value?: Partial<ProfileAddress>): ProfileAddress => ({
  street_address: value?.street_address ?? "",
  province_code: value?.province_code ?? "",
  city_code: value?.city_code ?? "",
  district_code: value?.district_code ?? "",
  village_code: value?.village_code ?? "",
  postal_code: value?.postal_code ?? "",
  same_as_ktp: value?.same_as_ktp ?? false,
});
