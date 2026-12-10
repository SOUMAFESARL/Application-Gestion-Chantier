import { redirect } from "next/navigation";

export default function Page() {
  redirect("/abonnement?onglet=factures");
}
