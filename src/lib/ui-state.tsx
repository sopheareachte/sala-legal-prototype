"use client";

import React, { createContext, useContext, useState } from "react";

/** Global "create" dialogs, so the top bar and any page can open them. */
interface UIState {
  newCase: boolean;
  setNewCase: (v: boolean) => void;
  newContract: boolean;
  setNewContract: (v: boolean) => void;
  newClient: boolean;
  setNewClient: (v: boolean) => void;
  newStaff: boolean;
  setNewStaff: (v: boolean) => void;
}

const Ctx = createContext<UIState | null>(null);

export function UIStateProvider({ children }: { children: React.ReactNode }) {
  const [newCase, setNewCase] = useState(false);
  const [newContract, setNewContract] = useState(false);
  const [newClient, setNewClient] = useState(false);
  const [newStaff, setNewStaff] = useState(false);
  return (
    <Ctx.Provider value={{ newCase, setNewCase, newContract, setNewContract, newClient, setNewClient, newStaff, setNewStaff }}>
      {children}
    </Ctx.Provider>
  );
}

export function useUI() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useUI must be used inside UIStateProvider");
  return v;
}
