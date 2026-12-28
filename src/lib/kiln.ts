const TIMEOUT_MS = 10000;

// Starts (POST) or stops (DELETE) a schedule, returns what went wrong or an empty string
export async function sendSchedule(method: "POST" | "DELETE", body?: object): Promise<string> {
  let response: Response;
  try {
    response = await fetch(import.meta.env.VITE_KILN_URL + "kiln/schedule", {
      method,
      body: body && JSON.stringify(body),
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    console.log(error);
    return "No answer from the kiln, check the status page to see what it is doing.";
  }
  if (response.ok) return "";
  // errors that don't come from kiln_api have no JSON body
  const reason = await response.json().then((json) => json.reason, () => undefined);
  return `The kiln refused this: ${reason ?? `error ${response.status}`}.`;
}
