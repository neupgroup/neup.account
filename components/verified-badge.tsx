
'use client';

import { useEffect, useState } from 'react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@neup/components/ui/tooltip';
import { CheckCircle2 } from 'lucide-react';
import { cn } from '@neup/core/utils';
import { getAccountVerification } from '@/services/manage/verifications';

type VerificationDetails = {
    category: string;
    verifiedAt: string;
};

export function VerifiedBadge({ accountId, className }: { accountId: string, className?: string }) {
    const [isVerified, setIsVerified] = useState<boolean>(false);
    const [verificationDetails, setVerificationDetails] = useState<VerificationDetails | null>(null);

    useEffect(() => {
        let isMounted = true;
        setIsVerified(false);
        setVerificationDetails(null);
        if (!accountId) return () => { isMounted = false; };

        const checkVerification = async () => {
            try {
                const data = await getAccountVerification(accountId);
                if (!isMounted) return;
                if (data && data.verified) {
                    setIsVerified(true);
                    setVerificationDetails({
                        category: data.category || 'Standard',
                        verifiedAt: data.verifiedAt || 'N/A',
                    });
                } else {
                    setIsVerified(false);
                }
            } catch (error) {
                if (!isMounted) return;
                console.error("Error fetching verification status:", error);
                setIsVerified(false);
            }
        };

        void checkVerification();
        return () => { isMounted = false; };
    }, [accountId]);

    if (!isVerified) {
        return null;
    }

    return (
        <TooltipProvider>
            <Tooltip>
                <TooltipTrigger asChild>
                    <CheckCircle2 className={cn("h-6 w-6 text-primary fill-blue-100", className)} />
                </TooltipTrigger>
                {verificationDetails && (
                    <TooltipContent>
                        <p className="font-semibold">Verified as {verificationDetails.category}</p>
                        <p className="text-xs text-muted-foreground">
                            Date: {verificationDetails.verifiedAt}
                        </p>
                    </TooltipContent>
                )}
            </Tooltip>
        </TooltipProvider>
    );
}
