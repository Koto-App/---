import { createServerFn } from "@tanstack/react-start";
import { requireUser } from "@/lib/auth-middleware";
import { assertAdmin } from "@/lib/banking.server";
import { firebaseSyncStatus, syncToFirebase } from "@/lib/firebase-sync.server";

export const getFirebaseSync = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    assertAdmin(context.user);
    return await firebaseSyncStatus();
  });

export const runFirebaseSync = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    assertAdmin(context.user);
    return await syncToFirebase(context.getBase44().asServiceRole);
  });