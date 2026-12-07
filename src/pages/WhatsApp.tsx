import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { WhatsAppConnect } from "@/components/whatsapp/WhatsAppConnect";

/** /whatsapp: connect the Companion to the student's WhatsApp. */
export default function WhatsApp() {
  return (
    <div className="min-h-screen bg-white pb-safe-tabbar md:pb-0">
      <div className="h-1 w-full bg-[#D4AF37]" />

      <header className="border-b border-[#E8DDB0] safe-top">
        <div className="max-w-2xl mx-auto px-4 md:px-6 h-14 md:h-16 flex items-center">
          <Link to="/chat" className="inline-flex items-center gap-2 text-sm text-[#1A1A1A]/70 hover:text-[#1A1A1A]">
            <ArrowLeft className="h-4 w-4" />
            Back to chat
          </Link>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 md:px-6 py-6 md:py-12">
        <div className="mb-6 md:mb-8">
          <h1 className="font-serif text-3xl md:text-4xl text-[#1A1A1A] tracking-tight">WhatsApp</h1>
          <p className="mt-2 text-[#1A1A1A]/70">Ask the Companion from WhatsApp, with the same answers as here.</p>
        </div>
        <WhatsAppConnect returnTo="/whatsapp" />
      </main>
    </div>
  );
}
