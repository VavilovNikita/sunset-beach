import GuestOrderClient from "@/components/GuestOrderClient";

// No auth guard, no staff layout (see app/order/layout.tsx) - a guest scanning a table's QR code
// is anonymous and unauthenticated by design (see the backend's PublicOrderingApi). `token` is
// the entire access control; there is nothing here to check server-side before rendering, so
// this page hands straight off to the client component, which does its own fetching/polling.
export default async function GuestOrderPage(
  props: {
    params: Promise<{ orderId: string }>;
    searchParams: Promise<{ t?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  return <GuestOrderClient orderId={params.orderId} token={searchParams.t ?? ""} />;
}
