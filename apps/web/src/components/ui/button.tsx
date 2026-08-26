import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-xl text-sm font-semibold whitespace-nowrap transition-all duration-200 ease-out outline-none select-none cursor-pointer focus-visible:ring-2 focus-visible:ring-indigo-500/50 focus-visible:ring-offset-2 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground hover:bg-primary/90 shadow-xs shadow-indigo-500/20 active:bg-primary/95",
        gradient:
          "bg-gradient-to-r from-indigo-600 via-indigo-500 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-bold shadow-md shadow-indigo-500/20 hover:shadow-indigo-500/35 border-0",
        subtle:
          "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/20 border border-indigo-500/20 font-semibold",
        outline:
          "border border-border/80 bg-card hover:bg-accent/80 hover:text-foreground text-foreground shadow-2xs dark:border-border/60",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary/80 border border-border/40 font-semibold",
        ghost:
          "hover:bg-accent/70 hover:text-foreground text-muted-foreground font-medium",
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
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
