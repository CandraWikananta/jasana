/**
 * Nama penyedia untuk ditampilkan (usulan D382, H124): nama usaha kalau ada,
 * selain itu nama lengkap pemiliknya. Satu sumber untuk detail penyedia, kartu
 * dan detail jasa, serta usulan taksonomi, supaya penyedia INDIVIDUAL tanpa
 * `business_name` tidak tampil sebagai "Penyedia perorangan".
 */
export function providerDisplayName(profile: { businessName: string | null; user: { fullName: string } }): string {
  return profile.businessName ?? profile.user.fullName;
}
