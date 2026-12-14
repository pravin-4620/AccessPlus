import { CityRide } from "../../components/CityRide";
import { useState, type FormEvent } from "react";
import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import {
  ArrowRight,
  Eye,
  EyeOff,
  UserRound,
  Mail,
  LockKeyhole,
} from "lucide-react";
import {
  loginInput,
  registerInput,
  type Registration,
} from "@accessplus/shared";
import { Action, Feedback, NextLink } from "../../components/Controls";
import { authApi } from "../../services/api/authApi";
import { useAccount, useAccountChange } from "./session";

export function AccountGate({
  admin = false,
  guest = false,
}: {
  admin?: boolean;
  guest?: boolean;
}) {
  const { data, error, isPending, refetch } = useAccount();
  const location = useLocation();
  if (error || isPending)
    return (
      <section className="wrap article">
        <h1>Account</h1>
        <Feedback error={!!error}>
          {error?.message ?? "Checking your session…"}
        </Feedback>
        {error && <Action onClick={() => void refetch()}>Try again</Action>}
      </section>
    );
  const from = location.state?.from;
  const destination =
    typeof from === "string" &&
    /^\/(admin(?:\/(?:reports|audit|users|facilities(?:\/(?:new|[a-f0-9]{24}))?))?|report(?:\?facility=[a-f0-9]{24})?|reports\/[a-f0-9]{24}(?:\/edit)?)$/.test(
      from,
    )
      ? from
      : "/profile";
  if (guest) return data ? <Navigate replace to={destination} /> : <Outlet />;
  if (!data)
    return (
      <Navigate
        replace
        to="/login"
        state={{ from: location.pathname + location.search }}
      />
    );
  if (admin && data.role !== "admin")
    return (
      <section className="wrap article">
        <h1>Administrator access required</h1>
        <NextLink to="/profile">My profile</NextLink>
      </section>
    );
  return <Outlet />;
}

export function AuthForm({ register = false }: { register?: boolean }) {
  const location = useLocation();
  const [visible, show] = useState(false);
  const [validation, setValidation] = useState("");
  const mutation = useAccountChange((values: Registration) =>
    register
      ? authApi.register(values)
      : authApi.login({ email: values.email, password: values.password }),
  );
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const values = {
      name: String(form.get("name") ?? ""),
      email: String(form.get("email")),
      password: String(form.get("password")),
    };
    const result = register
      ? registerInput.safeParse(values)
      : loginInput.safeParse({
          email: values.email,
          password: values.password,
        });
    if (!result.success) {
      const issue = result.error.issues[0];
      setValidation(issue?.message ?? "Check your information.");
      e.currentTarget
        .querySelector<HTMLInputElement>(
          'input[name="' + String(issue?.path[0]) + '"]',
        )
        ?.focus();
      return;
    }
    setValidation("");
    mutation.mutate(values);
  }
  const message = validation || mutation.error?.message;
  return (
    <section className="auth-layout">
      <div className="wrap">
        <div className="credentials">
          <div className="eyebrow">
            <UserRound />
            Community account
          </div>
          <h1>
            {register ? "Create account" : "Welcome back"}
            <span aria-hidden="true">.</span>
          </h1>
          <p>
            {register ? "Already a member?" : "New to AccessPlus?"}{" "}
            <Link state={location.state} to={register ? "/login" : "/register"}>
              {register ? "Sign in" : "Create an account"}
            </Link>
          </p>
          <form
            onSubmit={submit}
            onChange={() => {
              setValidation("");
              if (mutation.isError) mutation.reset();
            }}
          >
            {register && (
              <label>
                Your name
                <input
                  name="name"
                  autoComplete="name"
                  maxLength={80}
                  required
                />
              </label>
            )}
            <label>
              Email address
              <span className="mail-field">
                <Mail aria-hidden="true" />
                <input
                  placeholder="you@example.com"
                  type="email"
                  name="email"
                  autoComplete="email"
                  maxLength={254}
                  required
                />
              </span>
            </label>
            <label htmlFor="password">Password</label>
            <div className="password">
              <LockKeyhole aria-hidden="true" />
              <input
                placeholder={
                  register ? "Choose a password" : "Enter your password"
                }
                id="password"
                type={visible ? "text" : "password"}
                name="password"
                autoComplete={register ? "new-password" : "current-password"}
                required
                aria-describedby={register ? "hint" : undefined}
              />
              <Action
                className="icon"
                aria-label={visible ? "Hide password" : "Show password"}
                onClick={() => show(!visible)}
              >
                {visible ? <EyeOff /> : <Eye />}
              </Action>
            </div>
            {register && (
              <p id="hint">Use at least 12 characters, up to 72 bytes.</p>
            )}
            {message && <Feedback error>{message}</Feedback>}
            <Action
              className="primary"
              type="submit"
              disabled={mutation.isPending}
            >
              {mutation.isPending
                ? "Please wait…"
                : register
                  ? "Create account"
                  : "Sign in"}
              <ArrowRight />
            </Action>
          </form>
        </div>
      </div>
      <CityRide />
    </section>
  );
}
