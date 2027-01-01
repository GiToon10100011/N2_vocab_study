import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Plate } from "../ui";
import { COOKIE_NAME, SESSION_DAYS, checkPassword, createToken } from "@/lib/auth";

export const dynamic = "force-dynamic";

async function login(formData: FormData) {
  "use server";
  const password = String(formData.get("password") ?? "");
  if (!(await checkPassword(password))) redirect("/login?e=1");

  const jar = await cookies();
  jar.set(COOKIE_NAME, await createToken(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
  });
  redirect("/");
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ e?: string }>;
}) {
  const failed = (await searchParams).e === "1";

  return (
    <Plate>
      <h1 className="display rise rise-lead">
        N2
        <br />
        단어
      </h1>
      <p className="rise rise-2 mt-5 mb-8 font-normal">기기당 한 번만 입력하면 됩니다.</p>

      <form action={login}>
        <label className="flex flex-col gap-2">
          비밀번호
          <input
            type="password"
            name="password"
            autoFocus
            autoComplete="current-password"
            aria-invalid={failed || undefined}
            aria-describedby={failed ? "login-error" : undefined}
            className={`input h-16 ${failed ? "line-red" : ""}`}
          />
        </label>
        {failed && (
          <p id="login-error" role="alert" className="appear mt-2 text-red-ink">
            비밀번호가 맞지 않습니다.
          </p>
        )}
        <button type="submit" className="pill pill-lg mt-3 w-full">
          들어가기
        </button>
      </form>
    </Plate>
  );
}
