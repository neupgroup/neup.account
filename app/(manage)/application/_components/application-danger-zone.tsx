'use client';

import { useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@neup/components/ui/dialog';
import { Button } from '@neup/components/ui/button';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';
import { ChevronRight, Trash2 } from '@/components/icons';

type Props = {
  deleteAction: (formData: FormData) => Promise<void>;
};

// Show a grouped danger card and require confirmation before deleting the application.
export function ApplicationDangerZone({ deleteAction }: Props) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <CardGroup>
        <CardGroupItem onClick={() => setIsOpen(true)} className="text-left">
          <Trash2 className="h-5 w-5 shrink-0 text-destructive" />
          <span className="min-w-0 flex-1">
            <span className="block font-medium text-destructive">Danger Zone</span>
            <span className="block text-sm text-muted-foreground">Delete this application.</span>
          </span>
          <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
        </CardGroupItem>
      </CardGroup>

      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete this application?</DialogTitle>
            <DialogDescription>
              This will permanently delete this application and its management data. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button htmlType="button" type="outlined" variant="primary" onClick={() => setIsOpen(false)}>
              Cancel
            </Button>
            <form action={deleteAction}>
              <Button htmlType="submit" type="solid" variant="danger">
                Delete Application
              </Button>
            </form>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
