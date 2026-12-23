import type { Metadata } from "next";
import type { ReactNode } from "react";
import { LabProvider } from "@/components/lab-provider";
import AppShell from "@/components/app-shell";
import "./globals.css";
export const metadata: Metadata = { title: "Виртуальный кабинет — учись, исследуя", description: "Интерактивная 3D-лаборатория по физике, химии и информатике для школьников 7–11 классов. Учебные опыты и 3D-песочница-конструктор." };
export default function RootLayout({ children }: { children: ReactNode }) { return <html lang="ru"><body><LabProvider><AppShell>{children}</AppShell></LabProvider></body></html>; }
