import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignupForm } from "@/components/auth-forms";
import { hasAccount } from "@/lib/auth";

export const metadata: Metadata = { title: "Create account" };

export default function SignupPage() {
  if (hasAccount()) redirect("/login");
  return (
    <>
      <h1 className="text-[20px] font-semibold tracking-tight">Create your account</h1>
      <p className="text-[13px] text-ink-2 mt-1 mb-5">One owner account protects everything in PeaK. Choose a password you don&apos;t use elsewhere.</p>
      <SignupForm />
    </>
  );
}
