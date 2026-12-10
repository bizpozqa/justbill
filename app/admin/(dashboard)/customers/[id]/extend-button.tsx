"use client";

import { extendSubscription, setSubscriptionStatus } from "@/lib/actions/admin-actions";
import { Button } from "@/lib/ui";

export function ExtendButtons({ subscriptionId, status }: { subscriptionId: string; status: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button size="sm" variant="secondary" onClick={() => extendSubscription(subscriptionId, 7)}>+7 days</Button>
      <Button size="sm" variant="secondary" onClick={() => extendSubscription(subscriptionId, 30)}>+30 days</Button>
      {status === "SUSPENDED" ? (
        <Button size="sm" onClick={() => setSubscriptionStatus(subscriptionId, "ACTIVE")}>Activate</Button>
      ) : (
        <Button size="sm" variant="danger" onClick={() => setSubscriptionStatus(subscriptionId, "SUSPENDED")}>Suspend</Button>
      )}
    </div>
  );
}
