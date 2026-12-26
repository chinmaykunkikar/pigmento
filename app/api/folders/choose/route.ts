import { fail, ok } from "@/lib/api/response";
import { canChooseFolder, chooseFolder } from "@/lib/choose-folder";

export async function POST(req: Request) {
  if (!canChooseFolder()) return fail("there is no folder window on this computer", 501);
  try {
    return ok({ path: await chooseFolder(req.signal) });
  } catch {
    return fail("The folder window couldn’t open. Paste the folder’s path instead.", 500);
  }
}
