/* eslint-disable @typescript-eslint/no-unused-vars */
'use client';
import { Fragment } from "react";
import { MdCorporateFare } from "react-icons/md";
import { ChevronDownIcon } from "lucide-react";
import {
    Accordion,
    AccordionContent,
    AccordionItem,
    AccordionTrigger,
} from "@/components/ui/accordion";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Button } from "../ui/button";
import { cn } from "@/lib/utils";
import { useSidebarStore } from "@/store/sidebar-store";

export default function TxButton() {
    const { selected, setSelected, defaultValue, setDefaultValue } = useSidebarStore();
    const tags = [
        'Send Payments',
        'Scheduled Payments',
        'Payment Requests',
    ];

    return (
        <Accordion type="single" collapsible className="h-auto w-full" defaultValue={defaultValue}>
            <AccordionItem value="payment" className="border-none h-auto">
                <AccordionTrigger
                    className={cn(
                        "AccordionTrigger px-4 sm:px-6 lg:px-8 hover:no-underline [&>svg]:hidden cursor-pointer",
                        "bg-primary text-primary-foreground hover:bg-primary/90",
                        "rounded-md shadow transition-colors",
                        "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    )}
                    suppressHydrationWarning
                >
                    <div className="flex items-center justify-center gap-4 w-full">
                        <MdCorporateFare size={16} />
                        <span className="text-md">Payments</span>
                        <ChevronDownIcon
                            className="AccordionChevron ml-auto h-4 w-4 shrink-0 transition-transform duration-300"
                            aria-hidden
                        />
                    </div>
                </AccordionTrigger>
                <AccordionContent className="flex flex-col gap-4 text-balance px-2 py-4">
                    <ScrollArea className="h-auto w-full">
                        <div className="p-4">
                            {tags.map((tag) => (
                                <Fragment key={tag}>
                                    <Button
                                        className={`w-full cursor-pointer group ${selected?.includes(tag) ? 'bg-gray-200' : ''}`}
                                        variant={selected === tag ? 'outline' : 'ghost'}
                                        size='default'
                                        onClick={() => {
                                            setSelected('payment-' + tag);
                                            setDefaultValue('payment');
                                        }}
                                    >
                                        <div className="flex items-center justify-start gap-4 w-full">
                                            <span className="text-md">{tag}</span>
                                        </div>
                                    </Button>
                                    <Separator className="my-2" />
                                </Fragment>
                            ))}
                        </div>
                    </ScrollArea>
                </AccordionContent>
            </AccordionItem>
        </Accordion>
    );
};