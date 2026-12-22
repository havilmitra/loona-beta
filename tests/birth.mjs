import assert from "node:assert/strict";
export async function enterBirth(p, name, known = false) {
  const submit = p.getByRole("button", { name: "Sign up", exact: true });
  await p.waitForSelector("[name=firstName]");
  assert.ok(await submit.isDisabled());
  assert.equal(await p.locator("nav").count(), 0);
  await p.locator("[name=firstName]").fill(name);
  await p.locator("[name=birthDate]").fill("2000-02-01");
  await p.getByPlaceholder("Search city of birth").fill("New York");
  assert.ok(await submit.isDisabled());
  await p.locator("button.block").first().click();
  assert.ok(await submit.isDisabled());
  if (known) await p.locator("[name=birthTime]").fill("09:30");
  else await p.locator("[name=unknownTime]").check();
  assert.ok(await submit.isEnabled());
  await submit.click();
}
