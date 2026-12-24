import { createFileRoute } from "@tanstack/react-router";

import { CONTACT_URL, TextLink } from "../components/site";
import { pageHead } from "../lib/site-head";

const SupportPage = () => (
  <main id="main" className="wrap pt-page-top max-w-[680px]">
    <h1 className="font-book text-5xl leading-none tracking-tight md:text-6xl">
      Support
    </h1>
    <article className="text-muted-foreground [&_h2]:text-foreground leading-letter mt-10 text-base [&_h2]:mt-10 [&_h2]:mb-3 [&_h2]:text-xl [&_h2]:leading-tight [&_h2]:font-medium [&_h2]:tracking-tight [&_p]:mb-4">
      <p>
        Send feedback from your account in the app, or write to Jake directly.
      </p>
      <TextLink href={CONTACT_URL}>Contact Jake</TextLink>

      <h2>You can’t sign in</h2>
      <p>
        PCOBooster uses your Planning Center login, and your church needs
        Planning Center Services. If you forgot your password, reset it on
        Planning Center’s sign-in page.
      </p>

      <h2>You can’t see or change something</h2>
      <p>
        You have the same permissions here as in Planning Center Services. An
        administrator at your church can change them there.
      </p>

      <h2>Delete your account</h2>
      <p>
        In the iPhone or iPad app, open your account and choose Delete Account.
        Without the app, contact Jake and ask. Nothing in Planning Center
        changes.
      </p>
    </article>
  </main>
);

export const Route = createFileRoute("/support")({
  head: () =>
    pageHead({
      title: "Support",
      description:
        "Get help with PCOBooster, and manage or delete your account.",
      pathname: "/support",
    }),
  component: SupportPage,
});
