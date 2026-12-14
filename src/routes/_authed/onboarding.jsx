import { createFileRoute } from "@tanstack/react-router";
import OnboardingFlow from "@/components/onboarding/OnboardingFlow";

export const Route = createFileRoute("/_authed/onboarding")({
  component: OnboardingPage,
});

function OnboardingPage() {
  return (
    <div className="mx-auto max-w-md py-6">
      <OnboardingFlow />
    </div>
  );
}