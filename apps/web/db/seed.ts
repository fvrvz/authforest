import { defineSeed } from "void/seed";
import { ensureSeeded } from "#server/seed";

export default defineSeed(async () => {
  await ensureSeeded();
});
