import { redirect } from "next/navigation";

export default function Page() {
  redirect("/parametres/configuration?onglet=documents");
}
