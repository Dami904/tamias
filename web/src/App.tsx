import { AgentPage } from "./pages/AgentPage";
import { LabPage } from "./pages/LabPage";
import { Landing } from "./pages/Landing";
import { NotFoundBody } from "./pages/NotFound";
import { ShopPage } from "./pages/ShopPage";
import { VerifyPage } from "./pages/VerifyPage";
import { Desk } from "./pages/console/Desk";
import { Inbox } from "./pages/console/Inbox";
import { JobDesk } from "./pages/console/JobDesk";
import { NewJob } from "./pages/console/NewJob";
import { Shell } from "./pages/console/Shell";
import { useLocation } from "./ui/hooks";
import { parseRoute } from "./ui/route";
import { WalletProvider } from "./ui/wallet";

function Page() {
  const route = parseRoute(useLocation());
  switch (route.name) {
    case "landing":
      return <Landing />;
    case "desk":
      return <Desk />;
    case "inbox":
      return <Inbox />;
    case "new":
      return <NewJob />;
    case "job":
      return <JobDesk key={route.id} id={route.id} seq={route.seq} />;
    case "agent":
      return <AgentPage key={route.address} address={route.address} />;
    case "shop":
      return <ShopPage />;
    case "lab":
      return <LabPage />;
    case "verify":
      return <VerifyPage key={JSON.stringify(route.params)} params={route.params} />;
    default:
      return (
        <Shell tab="desk" title="Not found">
          <NotFoundBody />
        </Shell>
      );
  }
}

export function App() {
  return (
    <WalletProvider>
      <Page />
    </WalletProvider>
  );
}
