"use client";

import { useState } from "react";
import { RefreshCw, RotateCcw, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Field, PageHeader } from "@/components/common";
import { money } from "@/lib/format";
import { navigate } from "@/lib/router";
import { useDB } from "@/lib/store";
import { FirmFields, FirmHeaderPreview } from "./setup";

export function SettingsView() {
  const { db, updateFirm, reset } = useDB();
  const [confirm, setConfirm] = useState(false);
  const [rate, setRate] = useState(String(db.firm.khrRate));

  return (
    <div>
      <PageHeader title="Firm settings" kh="ការកំណត់" description="Your firm's details appear on invoices, receipts and document headers. Changes save as you type." />
      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <Card>
          <CardHeader>
            <CardTitle>Firm profile</CardTitle>
            <CardDescription>All fields are optional.</CardDescription>
          </CardHeader>
          <CardContent>
            <FirmFields />
          </CardContent>
        </Card>
        <div className="grid content-start gap-6">
          <div>
            <p className="mb-2 text-sm font-medium">Header preview</p>
            <FirmHeaderPreview />
          </div>
          <Card>
            <CardHeader>
              <CardTitle>Currency</CardTitle>
              <CardDescription>Invoices can be in US dollars or riel. This rate converts between them.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3">
              <Field label="Riel per 1 USD" htmlFor="khr-rate">
                <div className="flex gap-2">
                  <Input id="khr-rate" type="number" min={1} value={rate} onChange={(e) => setRate(e.target.value)} />
                  <Button
                    onClick={() => {
                      const n = Number(rate);
                      if (!n || n < 1) return toast.error("Enter a rate above 0");
                      updateFirm({ khrRate: n });
                      toast.success(`Rate saved: 1 USD = ${n.toLocaleString()} ៛`);
                    }}
                  >
                    Save
                  </Button>
                </div>
              </Field>
              <p className="text-xs text-muted-foreground">
                Example: {money(100)} = {money(100 * (Number(rate) || db.firm.khrRate), "KHR")}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Prototype tools</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2">
              <Button variant="outline" className="justify-start" onClick={() => navigate("setup")}>
                <Wand2 /> Run first-time setup again
              </Button>
              <Button variant="outline" className="justify-start text-destructive" onClick={() => setConfirm(true)}>
                <RotateCcw /> Reset sample data
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset sample data?</DialogTitle>
            <DialogDescription>
              This removes the cases, contracts, clients, invoices and changes you made in this browser and loads the original sample data.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                reset();
                setConfirm(false);
                toast.success("Sample data restored");
                navigate("dashboard");
              }}
            >
              <RefreshCw /> Reset
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
