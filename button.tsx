import React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";
import { twMerge } from "tailwind-merge";
const variants = cva(
  "inline-flex items-center justify-center gap-2 rounded-full font-medium transition-colors disabled:opacity-40",
  {
    variants: {
      variant: {
        default: "bg-[#373340] text-white hover:bg-[#786298] px-5 py-3",
        outline: "border border-[#d9d0e4] px-4 py-3 hover:bg-white",
      },
    },
  },
);
export function Button({
  asChild = false,
  variant = "default",
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  asChild?: boolean;
  variant?: "default" | "outline";
}) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp className={twMerge(variants({ variant }), className)} {...props} />
  );
}
