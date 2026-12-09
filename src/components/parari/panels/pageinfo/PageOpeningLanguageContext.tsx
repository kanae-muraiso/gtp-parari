"use client";
import {createContext} from "react";
import type {PageOpeningLanguage} from "@/lib/parari/i18n/pageViewerLanguage";
export const PageOpeningLanguageContext=createContext<{value:PageOpeningLanguage;onChange:(value:PageOpeningLanguage)=>void}|null>(null);
