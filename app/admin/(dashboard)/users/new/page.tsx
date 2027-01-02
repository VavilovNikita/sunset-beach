import SubpageBackLink from "@/components/admin/SubpageBackLink";
import { requireAdminUser } from "@/lib/rbac";
import UserForm from "@/components/admin/UserForm";

export const metadata = { title: "New user" };

export default async function NewUserPage() {
  await requireAdminUser();

  return (
    <div>
      <SubpageBackLink href="/admin/users" label="Users" />
      <p className="eyebrow text-sea mb-2">Staff</p>
      <h1 className="font-display italic text-3xl mb-8">New user</h1>
      <UserForm />
    </div>
  );
}
