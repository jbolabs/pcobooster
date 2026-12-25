import { ParentLink } from "@/components/parent-link";
import { Button } from "@/components/ui/button";

export const BackToServices = () => (
  <Button
    variant="outline"
    nativeButton={false}
    render={<ParentLink to="/services" />}
  >
    Go to Services
  </Button>
);
