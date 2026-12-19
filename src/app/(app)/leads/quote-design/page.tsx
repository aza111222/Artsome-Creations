import { QuoteBuilder } from "@/components/chat/quote-builder";

/** Design preview of the new quote flow (sample data, nothing is saved). */
export default function Page() {
  return (
    <div className="flex justify-center p-4">
      <QuoteBuilder />
    </div>
  );
}
