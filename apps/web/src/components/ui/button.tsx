import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-xl text-sm font-semibold whitespace-nowrap transition-all duration-200 ease-out outline-none select-none cursor-pointer focus-visible:ring-2 focus-visible:ring-indigo-500/50 focus-visible:ring-offset-2 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground hover:bg-indigo-700 dark:hover:bg-indigo-500 shadow-xs active:bg-indigo-800 border border-transparent",
        gradient:
          "bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 text-white font-semibold shadow-sm border border-transparent",
        subtle:
          "bg-indigo-600/12 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-600/20 border border-indigo-600/25 font-semibold",
        outline:
          "border border-border bg-card hover:bg-accent text-foreground shadow-2xs font-semibold",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary/80 border border-border font-semibold",
        ghost:
          "hover:bg-accent text-foreground/80 hover:text-foreground font-medium",
        destructive:
          "bg-destructive text-destructive-foreground hover:bg-destructive/90 shadow-xs font-semibold",
        link: "text-primary underline-offset-4 hover:underline font-medium p-0 h-auto",
      },
      size: {
        default: "h-9.5 px-4 gap-2 text-sm rounded-xl",
        xs: "h-7 px-2.5 gap-1 rounded-lg text-xs",
        sm: "h-8 px-3 gap-1.5 rounded-lg text-xs font-semibold",
        lg: "h-11 px-5 gap-2.5 text-base rounded-xl font-bold",
        icon: "size-9.5 rounded-xl",
        "icon-xs": "size-7 rounded-lg [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-8 rounded-lg [&_svg:not([class*='size-'])]:size-3.5",
        "icon-lg": "size-11 rounded-xl [&_svg:not([class*='size-'])]:size-5",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild,
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
