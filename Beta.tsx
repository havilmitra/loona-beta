import { Dashboard } from "./Dashboard";
import { QaReview } from "./QaReview";
import React, { useState, useEffect } from "react";
import { Button } from "./button";
import { MailPlus, ChevronLeft, RefreshCw, Copy } from "lucide-react";
import "./beta.css";

export function BetaPanel({ account, request, close }) {
  const [data, set] = useState<any>(null),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [email, type] = useState(""),
    [message, write] = useState(""),
    [sent, done] = useState(false),
    [copied, copy] = useState(false);
  const admin = account.admin;
  const [review, showReview] = useState(false);
  async function act(action, email = "") {
    if (busy) return;
    wait(true);
    fail("");
    copy(false);
    try {
      const result = await request("beta", {
        id: account.id,
        action,
        email,
        message: action === "feedback" ? message : undefined,
      });
      if (action === "feedback") {
        done(true);
        write("");
      } else {
        set(result);
        type("");
      }
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    if (admin) act("list");
  }, [account.id]);
  const invite = data?.invite;
  const date = (ms) =>
    new Date(ms).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  const [desktop, wide] = useState(
    () => matchMedia("(min-width: 960px)").matches,
  );
  useEffect(() => {
    const mq = matchMedia("(min-width: 960px)");
    const change = () => wide(mq.matches);
    mq.addEventListener("change", change);
    return () => mq.removeEventListener("change", change);
  }, []);
  const content = (
    <div className="betaPanel">
      {(!admin || !desktop) && (
        <>
          <button className="link" onClick={close}>
            <ChevronLeft size={18} /> Back to Loona
          </button>
          <h1>{admin ? "Beta admin" : "Beta feedback"}</h1>
          {admin && (
            <button
              className="link"
              aria-expanded={review}
              onClick={() => showReview(!review)}
            >
              {review
                ? "Back to invites and feedback"
                : "Question & answer log"}
            </button>
          )}
          {admin && review && <QaReview id={account.id} request={request} />}
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {review && !desktop ? null : !admin ? (
        <article>
          <h2>How’s Loona working for you?</h2>
          <p>
            Tell us what worked, what felt off or where you got stuck. The beta
            admin sees your email and this message. Leave out sensitive details.
          </p>
          <textarea
            aria-label="Feedback"
            placeholder="Share your feedback…"
            rows={5}
            maxLength={1500}
            value={message}
            onChange={(e) => {
              write(e.target.value);
              done(false);
            }}
          />
          <Button
            disabled={busy || !message.trim()}
            onClick={() => act("feedback")}
          >
            Send feedback
          </Button>
          {sent && <p role="status">Thanks, your feedback is saved.</p>}
        </article>
      ) : (
        <>
          <article className="inviteForm">
            <h2>Invite a tester</h2>
            <p>
              One email, one code, seven days to join. Pro is free throughout
              the beta.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                act("invite", email);
              }}
            >
              <input
                type="email"
                aria-label="Tester email"
                autoComplete="off"
                value={email}
                placeholder="Tester email address"
                required
                onChange={(e) => type(e.target.value)}
              />
              <Button disabled={busy}>
                <MailPlus size={18} />
                Create invite
              </Button>
            </form>
            {invite ? (
              <div role="status" className="issued">
                <b>{invite.email}</b>
                <code>{invite.code}</code>
                <small>
                  Copy this code now. It won’t be shown again. Expires{" "}
                  {date(invite.expires)}.
                </small>
                <Button
                  variant="outline"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(invite.code);
                      copy(true);
                    } catch {
                      fail("Select and copy the code manually.");
                    }
                  }}
                >
                  <Copy size={16} />
                  {copied ? "Copied" : "Copy code"}
                </Button>
              </div>
            ) : (
              <small>
                Codes are shown once. Share the code privately with the invited
                email address. Loona won’t send an email.
              </small>
            )}
          </article>
          <div className="between">
            <h2>Invites · {data?.pending.length ?? 0}</h2>
            <button
              aria-label="Refresh admin panel"
              className="link"
              disabled={busy}
              onClick={() => act("list")}
            >
              <RefreshCw size={17} />
            </button>
          </div>
          {data?.pending.length === 0 && <p>No pending invites.</p>}
          {data?.pending.map((i) => (
            <article key={i.email}>
              <b>{i.email}</b>
              <small>
                {i.expires <= Date.now()
                  ? "Expired"
                  : "Expires " + date(i.expires)}
              </small>
              <div className="between">
                <button
                  className="link"
                  disabled={busy}
                  onClick={() => {
                    if (
                      confirm("Replace the previous code for " + i.email + "?")
                    ) {
                      act("invite", i.email);
                      window.scrollTo(0, 0);
                    }
                  }}
                >
                  Replace code
                </button>
                <button
                  className="link"
                  disabled={busy}
                  onClick={() => {
                    if (confirm("Revoke the invite for " + i.email + "?"))
                      act("cancel", i.email);
                  }}
                >
                  Revoke
                </button>
              </div>
            </article>
          ))}
          <h2>Testers · {data?.testers.length ?? 0}</h2>
          {data?.testers.length === 0 && <p>No testers have joined yet.</p>}
          {data?.testers.map((t) => (
            <article key={t.email}>
              <b>{t.email}</b>
              <div className="between">
                <small>{t.active ? "Active" : "Paused"}</small>
                <button
                  className="link"
                  disabled={busy}
                  onClick={() => {
                    if (
                      t.active &&
                      !confirm(
                        "Sign out " + t.email + " and pause their access?",
                      )
                    )
                      return;
                    act(t.active ? "pause" : "restore", t.email);
                  }}
                >
                  {t.active ? "Pause access" : "Restore access"}
                </button>
              </div>
            </article>
          ))}
          <h2>Latest feedback</h2>
          {data?.feedback.length === 0 && (
            <p>Feedback from testers will appear here.</p>
          )}
          {data?.feedback.map((f, i) => (
            <article key={i}>
              <b>{f.email}</b>
              <small>{date(f.created)}</small>
              <p className="whitespace-pre-wrap">{f.message}</p>
            </article>
          ))}
        </>
      )}
    </div>
  );
  return admin && desktop ? (
    <Dashboard account={account} request={request} close={close}>
      {content}
    </Dashboard>
  ) : (
    content
  );
}
