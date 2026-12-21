import { deserialize } from "$app/forms";

export async function postSvelteKitAction(url: string, body: FormData) {
  const response = await fetch(url, {
    method: "POST",
    headers: { accept: "application/json", "x-sveltekit-action": "true" },
    body,
  });

  return deserialize(await response.text());
}
