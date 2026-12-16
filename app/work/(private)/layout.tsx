import { SignOutButton } from "@/components/work/SignOutButton";
import { WorkFrame } from "@/components/work/WorkFrame";
import { requireWorkSession } from "@/lib/work/guard";

export default async function PrivateWorkLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireWorkSession();

  return (
    <WorkFrame
      account={
        <div className="flex items-center gap-3">
          {user.email ? (
            <p className="hidden max-w-56 truncate text-sm text-muted sm:block">
              {user.email}
            </p>
          ) : null}
          <SignOutButton />
        </div>
      }
    >
      {children}
    </WorkFrame>
  );
}
