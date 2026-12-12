import {
  closePeer,
  hashAddress,
  IP_HASH_HEADER,
  openPeer,
  type PeerState,
  receive,
  upgradeRefusal,
} from "@features/cursors/relay";
import { type Connection, type ConnectionContext, routePartykitRequest, Server } from "partyserver";

type Env = {
  CursorRoom: DurableObjectNamespace<CursorRoom>;
  ALLOWED_ORIGINS: string;
  IP_HASH_SALT?: string;
};

export class CursorRoom extends Server<Env> {
  static override options = { hibernate: true };

  override onConnect(connection: Connection<PeerState>, { request }: ConnectionContext): void {
    openPeer(
      connection,
      {
        page: new URL(request.url).searchParams.get("page"),
        ipHash: request.headers.get(IP_HASH_HEADER),
        now: Date.now(),
      },
      this.getConnections<PeerState>(),
    );
  }

  override onMessage(connection: Connection<PeerState>, message: string | ArrayBuffer): void {
    receive(connection, message, Date.now(), this.getConnections<PeerState>());
  }

  override onClose(connection: Connection<PeerState>): void {
    closePeer(connection, this.getConnections<PeerState>());
  }
}

export default {
  async fetch(request, env) {
    const response = await routePartykitRequest(request, env, {
      async onBeforeConnect(upgrade, lobby) {
        const origin = upgrade.headers.get("Origin");
        const refusal = upgradeRefusal({ origin, room: lobby.name }, env.ALLOWED_ORIGINS);
        if (refusal) return new Response(null, { status: refusal });
        const ip = upgrade.headers.get("CF-Connecting-IP");
        if (!env.IP_HASH_SALT || !ip) return new Response(null, { status: 503 });

        const headers = new Headers(upgrade.headers);
        headers.set(IP_HASH_HEADER, await hashAddress(ip, env.IP_HASH_SALT));
        return new Request(upgrade, { headers });
      },
      onBeforeRequest: () => new Response(null, { status: 426 }),
    });
    return response ?? new Response(null, { status: 404 });
  },
} satisfies ExportedHandler<Env>;
