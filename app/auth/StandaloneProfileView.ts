import { createElement as h, Fragment } from "react";

type ProfileViewProps = {
  linked: boolean;
  facts: Array<{ label: string; value: string }>;
  addresses: Array<{ label: string; summary: string }>;
  account: { email: string; status: string; roles: Array<{ role: string }> };
};

export function StandaloneProfileView({ linked, facts, addresses, account }: ProfileViewProps) {
  return h(Fragment, null,
    linked ? h("div", { className: "standalone-profile-grid" },
      facts.map((fact) => h("div", { key: fact.label },
        h("span", null, fact.label), h("strong", null, fact.value))))
      : h("p", null, "Akun ini belum terhubung ke data karyawan. Hubungi HCGA."),
    addresses.length > 0 && h("section", { className: "standalone-profile-addresses" },
      h("h2", null, "Alamat"),
      addresses.map((address) => h("p", { key: address.label },
        h("strong", null, address.label), ": ", address.summary))),
    h("div", { className: "standalone-profile-account" },
      h("span", null, `Email akun: ${account.email}`),
      h("span", null, `Status akun: ${account.status}`),
      h("span", null, `Peran: ${account.roles.map((role) => role.role).join(", ") || "—"}`))
  );
}
