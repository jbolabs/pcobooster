import { ParentLink } from "@/components/parent-link";
import { buttonVariants } from "@/components/ui/button-variants";

export const BackToServices = () => (
  <ParentLink to="/services" className={buttonVariants({ variant: "outline" })}>
    Go to Services
  </ParentLink>
);
