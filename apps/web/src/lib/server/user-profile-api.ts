import * as v from "valibot";
import { UpdateUserProfileSchema } from "#schemas/user.schema";
import { updateUserProfile } from "#server/user-service";

const noStoreHeaders = { "cache-control": "no-store" };

function errorResponse(status: number, error: string, description?: string): Response {
  return Response.json(
    { error, ...(description ? { description } : {}) },
    { status, headers: noStoreHeaders },
  );
}

export async function handleUserProfilePatch(
  username: string,
  request: Request,
): Promise<Response> {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return errorResponse(400, "Invalid input", "Request body must be valid JSON.");
  }

  const parsed = v.safeParse(UpdateUserProfileSchema, payload);
  if (!parsed.success) {
    return errorResponse(
      400,
      "Invalid input",
      parsed.issues.map((issue) => issue.message).join("; "),
    );
  }

  const result = await updateUserProfile(username, parsed.output);
  switch (result.kind) {
    case "empty":
      return errorResponse(400, "No Fields to Update");
    case "not-found":
      return errorResponse(404, "User not found");
    case "email-conflict":
      return errorResponse(409, "Email is already in use");
    case "updated":
      return Response.json(
        { data: result.user, message: "User updated successfully" },
        { headers: noStoreHeaders },
      );
  }
}
