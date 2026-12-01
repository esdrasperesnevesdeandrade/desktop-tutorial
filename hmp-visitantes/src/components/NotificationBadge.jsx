import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Bell } from "lucide-react";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";

export default function NotificationBadge() {
  const { data: notifications = [] } = useQuery({
    queryKey: ['notifications-badge'],
    queryFn: () => base44.entities.Notification.list('-created_date', 100),
    refetchInterval: 60000, // Atualizar a cada 1 minuto
  });

  const unreadCount = notifications.filter(n => !n.is_read).length;

  return (
    <Link to={createPageUrl('Notificacoes')}>
      <Button variant="outline" size="icon" className="relative">
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <Badge
            className="absolute -top-2 -right-2 h-5 w-5 flex items-center justify-center p-0 bg-red-500"
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </Badge>
        )}
      </Button>
    </Link>
  );
}