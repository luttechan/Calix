import { createContext, useContext } from "react";
export const Theatre=createContext(false);
export function useTheatre(){return useContext(Theatre)}
