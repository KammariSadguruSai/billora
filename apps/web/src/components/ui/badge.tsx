import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "group/badge inline-flex h-5.5 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-full border border-transparent px-2.5 py-0.5 text-[11px] font-bold tracking-tight whitespace-nowrap transition-all duration-150 select-none [&>svg]:pointer-events-none [&>svg]:size-3!",
  {
    variants: {
      variant: {
        default: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/25",
        secondary: "bg-secondary text-secondary-foreground border border-border/50",
        destructive: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/25",
        outline: "border border-border/80 text-foreground bg-card/60",
        ghost: "bg-muted/60 text-muted-foreground",
        success: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/25",
        warning: "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/25",
        link: "text-primary underline-offset-4 hover:underline",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant = "default",
  render,
  ...props
}: useRender.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      {
        className: cn(badgeVariants({ variant }), className),
      },
      props
    ),
    render,
    state: {
      slot: "badge",
      variant,
    },
  })
}

export { Badge, badgeVariants }
