const jwt = require('jsonwebtoken');
const { User, Message, Signalement } = require('../models');
const logger = require('../utils/logger');
const { dispatchLiveToStation } = require('../utils/policeDispatch');
const { activeLiveSessions } = require('../utils/liveSessions');

const withoutVideoChunks = (session = {}) => {
  const { videoChunks, ...payload } = session;
  return payload;
};

const setupSocket = (io) => {
  const normalizeRole = (role) => String(role || '').trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
  const isCommissariatRole = (role) => ['commissariat', 'compte commissariat'].includes(normalizeRole(role));
  const isPoliceRole = (role) => [...['police', 'policier', 'gendarmerie', 'force ordre'], 'commissariat', 'compte commissariat'].includes(normalizeRole(role));
  const isPoliceRelevantSignalement = (type) => ['violence', 'vol', 'accident'].includes(String(type || '').trim().toLowerCase());
  const isCitizenRole = (role) => normalizeRole(role) === 'citoyen';
  const isCollaborateurRole = (role) => ['collaborateur', 'collaborator'].includes(normalizeRole(role));
  const isAdminRole = (role) => ['admin', 'administrateur'].includes(normalizeRole(role));

  // Middleware d'authentification pour les sockets
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token;
      
      if (!token) {
        return next(new Error('Authentication error'));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findByPk(decoded.id);

      const isActive = user?.isActive !== undefined ? user.isActive : user?.is_active !== false;
      if (!user || isActive === false) {
        return next(new Error('User not found'));
      }

      socket.user = user;
      next();
    } catch (err) {
      next(new Error('Authentication error'));
    }
  });
  
  io.on('connection', (socket) => {
    logger.info(`Socket connecté: ${socket.user.email} (${socket.user.role})`);
    
    // Rejoindre la room personnelle
    socket.join(`user_${socket.user.id}`);
    
    // Rejoindre les rooms par rôle
      if (isPoliceRole(socket.user.role)) {
        // Seuls les comptes commissariat écoutent la room générale.
        // Les agents reçoivent les directs affectés via leur room personnelle.
        if (isCommissariatRole(socket.user.role)) socket.join('commissariat_room');
        activeLiveSessions.forEach((payload) => {
          const recipientIds = Array.isArray(payload.assignedRecipientIds) ? payload.assignedRecipientIds.map(String) : [];
          const isAssignedAgent = recipientIds.includes(String(socket.user.id));
          if (!isCommissariatRole(socket.user.role) && !isAssignedAgent && (payload.assignedCommissariatId || recipientIds.length > 0)) return;
          const sessionPayload = withoutVideoChunks(payload);
          socket.emit('live_recording_started', sessionPayload);
          const hasGps = payload.latitude !== null && payload.latitude !== undefined
            && payload.longitude !== null && payload.longitude !== undefined;
          if (hasGps || payload.localisation) {
            socket.emit('live_recording_location', sessionPayload);
          }
          if (payload.frame) {
            socket.emit('live_recording_frame', sessionPayload);
          }
          (payload.videoChunks || []).forEach((chunk) => {
            socket.emit('live_recording_chunk', { ...sessionPayload, ...chunk });
          });
        });
    } else if (isCollaborateurRole(socket.user.role)) {
      socket.join('collaborateur_room');
    } else if (isAdminRole(socket.user.role)) {
      socket.join('admin_room');
    }
    
    // Nouveau signalement
    socket.on('new_signalement', async (data = {}) => {
      try {
        // Seul un citoyen peut annoncer un signalement. La police ne reçoit
        // que les catégories explicitement prévues pour son intervention.
        if (!isCitizenRole(socket.user.role)) return;
        if (isPoliceRelevantSignalement(data.type)) {
          io.to('commissariat_room').emit('signalement_received', {
            id: data.id,
            title: data.titre,
            type: data.type,
            timestamp: new Date()
          });
        }
        // L'administration conserve la visibilité sur tous les signalements.
        io.to('admin_room').emit('new_signalement_notification', data);
      } catch (error) {
        logger.error('Erreur new_signalement:', error);
      }
    });

    socket.on('live_recording_started', async (data) => {
      try {
        if (!isCitizenRole(socket.user.role)) return;
        const payload = {
          ...data,
          citizenId: socket.user.id,
          citizenName: `${socket.user.prenom || ''} ${socket.user.nom || ''}`.trim(),
          startedAt: new Date()
        };
        const notification = {
          ...payload,
          id: payload.sessionId,
          title: payload.titre || `Enregistrement en direct: ${payload.type || 'urgence'}`,
          message: 'Un citoyen vient de démarrer un signalement en direct.',
          isLiveRecording: true,
          timestamp: new Date()
        };
        // Alerter immédiatement tous les comptes police avant toute recherche
        // de commissariat ou tentative d'affectation géographique.
        io.to('commissariat_room').emit('new_signalement_notification', notification);
        const dispatchedPayload = await dispatchLiveToStation(io, payload, 'live_recording_started');
        if (payload.sessionId) activeLiveSessions.set(payload.sessionId, dispatchedPayload || payload);
      } catch (error) {
        logger.error('Erreur live_recording_started:', error);
      }
    });

    socket.on('live_recording_location', async (data) => {
      try {
        if (!isCitizenRole(socket.user.role)) return;
        const payload = {
          ...data,
          citizenId: socket.user.id,
          updatedAt: new Date()
        };
        const existing = activeLiveSessions.get(payload.sessionId) || {};
        const nextPayload = { ...existing, ...payload, status: 'recording' };
        if (payload.sessionId) {
          activeLiveSessions.set(payload.sessionId, nextPayload);
        }
        const dispatchedPayload = await dispatchLiveToStation(io, nextPayload, 'live_recording_location');
        if (payload.sessionId && dispatchedPayload) activeLiveSessions.set(payload.sessionId, dispatchedPayload);
      } catch (error) {
        logger.error('Erreur live_recording_location:', error);
      }
    });

    socket.on('live_recording_frame', async (data) => {
      try {
        if (!isCitizenRole(socket.user.role)) return;
        const payload = {
          ...data,
          citizenId: socket.user.id,
          frameAt: new Date()
        };
        const existing = activeLiveSessions.get(payload.sessionId) || {};
        const nextPayload = { ...existing, ...payload, status: 'recording' };
        if (payload.sessionId) {
          activeLiveSessions.set(payload.sessionId, nextPayload);
        }
        const dispatchedPayload = await dispatchLiveToStation(io, nextPayload, 'live_recording_frame');
        if (payload.sessionId && dispatchedPayload) activeLiveSessions.set(payload.sessionId, dispatchedPayload);
      } catch (error) {
        logger.error('Erreur live_recording_frame:', error);
      }
    });

    socket.on('live_recording_chunk', (data) => {
      try {
        if (!isCitizenRole(socket.user.role)) return;
        const payload = {
          ...data,
          citizenId: socket.user.id,
          chunkAt: new Date()
        };
        const existing = activeLiveSessions.get(payload.sessionId) || {};
        if (!payload.sessionId || !existing.sessionId) return;
        const videoChunk = {
          chunk: payload.chunk,
          sequence: Number(payload.sequence) || 0,
          mimeType: payload.mimeType || 'video/webm',
          durationMs: Number(payload.durationMs) || 500,
          chunkAt: payload.chunkAt
        };
        // Ne pas tronquer le direct : tous les fragments recus restent
        // disponibles pendant la session pour l'enregistrement complet.
        const videoChunks = [...(existing.videoChunks || []), videoChunk];
        const nextSession = {
          ...existing,
          videoChunks,
          videoChunkCount: videoChunks.length,
          videoMimeType: videoChunk.mimeType,
          updatedAt: payload.chunkAt
        };
        activeLiveSessions.set(payload.sessionId, nextSession);
        const outboundPayload = { ...withoutVideoChunks(nextSession), ...videoChunk };
        const recipientIds = nextSession.assignedRecipientIds || [];
        recipientIds.forEach((recipientId) => io.to(`user_${recipientId}`).emit('live_recording_chunk', outboundPayload));
        io.to('commissariat_room').emit('live_recording_chunk', outboundPayload);
      } catch (error) {
        logger.error('Erreur live_recording_chunk:', error);
      }
    });

    socket.on('live_recording_stopped', async (data) => {
      try {
        if (!isCitizenRole(socket.user.role)) return;
        const payload = {
          ...data,
          citizenId: socket.user.id,
          stoppedAt: new Date()
        };
        const existing = activeLiveSessions.get(payload.sessionId) || {};
        const dispatchedPayload = await dispatchLiveToStation(io, { ...existing, ...payload }, 'live_recording_stopped');
        if (payload.sessionId) activeLiveSessions.delete(payload.sessionId);
      } catch (error) {
        logger.error('Erreur live_recording_stopped:', error);
      }
    });
    
    // Envoyer un message
    socket.on('send_message', async (data) => {
      try {
        const message = await Message.create({
          expediteurId: socket.user.id,
          destinataireId: data.destinataireId,
          signalementId: data.signalementId || null,
          contenu: data.contenu
        });
        
        const messageData = {
          id: message.id,
          expediteurId: message.expediteurId,
          expediteurNom: `${socket.user.prenom} ${socket.user.nom}`,
          destinataireId: message.destinataireId,
          contenu: message.contenu,
          createdAt: message.createdAt
        };
        
        // Émettre au destinataire
        io.to(`user_${data.destinataireId}`).emit('new_message', messageData);
        io.to(`user_${data.destinataireId}`).emit('message_received', {
          ...messageData,
          titre: 'Nouveau message',
          message: `Message de ${messageData.expediteurNom}`
        });
        
        // Confirmation à l'expéditeur
        socket.emit('message_sent', messageData);
      } catch (error) {
        logger.error('Erreur send_message:', error);
        socket.emit('message_error', { error: 'Erreur lors de l\'envoi' });
      }
    });
    
    // Marquer un message comme lu
    socket.on('mark_message_read', async (messageId) => {
      try {
        await Message.update(
          { estLu: true, dateLecture: new Date() },
          { where: { id: messageId, destinataireId: socket.user.id } }
        );
        
        io.to(`user_${socket.user.id}`).emit('message_read', { messageId });
      } catch (error) {
        logger.error('Erreur mark_message_read:', error);
      }
    });
    
    // Mise à jour de statut de signalement
    socket.on('update_signalement_status', async (data) => {
      try {
        const signalement = await Signalement.findByPk(data.signalementId);
        
        if (signalement) {
          // Notifier l'auteur du signalement
          io.to(`user_${signalement.userId}`).emit('status_updated', {
            signalementId: data.signalementId,
            nouveauStatut: data.nouveauStatut,
            commentaire: data.commentaire
          });
        }
      } catch (error) {
        logger.error('Erreur update_signalement_status:', error);
      }
    });
    
    // Typing indicator
    socket.on('typing', (data) => {
      socket.to(`user_${data.destinataireId}`).emit('user_typing', {
        expediteurId: socket.user.id,
        expediteurNom: `${socket.user.prenom} ${socket.user.nom}`
      });
    });
    
    // Déconnexion
    socket.on('disconnect', () => {
      logger.info(`Socket déconnecté: ${socket.user.email}`);
    });
  });
};

module.exports = { setupSocket };
