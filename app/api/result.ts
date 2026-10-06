import { AuthApiError, AuthConfigurationError, AuthNetworkError } from "../auth/apiClient.ts";

// Phase 2 modules keep the V17.37 `{ data, error }` handling. Business-rule
// messages come from the API's `message`; other failures map from stable codes.
export type ApiError = { message: string; code: string };
export type ApiResult<T> = { data: T | null; error: ApiError | null };

const messages: Record<string, string> = {
  FORBIDDEN: "Anda tidak berwenang melakukan tindakan ini.",
  NOT_FOUND: "Data tidak ditemukan.",
  STATE_CONFLICT: "Status data sudah berubah. Muat ulang lalu coba lagi.",
  BUSINESS_RULE: "Permintaan tidak dapat diproses.",
  DUPLICATE: "Data yang sama sudah tercatat (duplikat).",
  DATA_IN_USE: "Data masih dipakai data lain sehingga tidak dapat dihapus.",
  REFERENCE_INVALID: "Data rujukan tidak valid atau sudah tidak tersedia.",
  REQUIRED_FIELD_MISSING: "Data wajib belum lengkap.",
  INVALID_VALUE: "Periksa kembali format data yang diisi.",
  INVALID_REQUEST: "Periksa kembali data yang dimasukkan.",
  EMPLOYEE_NOT_LINKED: "Akun belum terhubung ke data karyawan.",
  LINK_INVALID: "Tautan tidak valid.",
  LINK_EXPIRED: "Tautan sudah kedaluwarsa. Hubungi HCGA untuk tautan baru.",
  UNAUTHORIZED: "Sesi berakhir. Silakan masuk kembali.",
  PASSWORD_CHANGE_REQUIRED: "Ganti kata sandi terlebih dahulu.",
};

export function apiError(error: unknown): ApiError {
  if (error instanceof AuthApiError) {
    return { code: error.code, message: error.detail || messages[error.code] || "Layanan belum tersedia. Silakan coba lagi." };
  }
  if (error instanceof AuthConfigurationError) return { code: error.code, message: "Alamat API belum dikonfigurasi dengan benar." };
  if (error instanceof AuthNetworkError) return { code: error.code, message: "Tidak dapat menghubungi layanan. Periksa koneksi lalu coba lagi." };
  return { code: "UNKNOWN", message: "Terjadi kesalahan. Silakan coba lagi." };
}

export async function toResult<T>(request: Promise<T>): Promise<ApiResult<T>> {
  try { return { data: await request, error: null }; }
  catch (error) { return { data: null, error: apiError(error) }; }
}

export const enc = encodeURIComponent;
