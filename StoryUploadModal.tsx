import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  Modal,
  Image,
  Dimensions,
  StatusBar,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { 
  X, 
  Camera, 
  Image as ImageIcon, 
  Video as VideoIcon,
  User,
  Users
} from 'lucide-react-native';
import { useAuthStore } from '@/store/auth-store';
import Colors from '@/constants/colors';
import { uploadMedia } from '@/utils/uploadUtils';
import { uploadMediaBase64 } from '@/utils/uploadUtilsBase64';
import { debugUploadContext, logUploadDebugInfo } from '@/utils/debugUpload';

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

interface StoryUploadModalProps {
  visible: boolean;
  onClose: () => void;
  onSuccess: () => void;
  initialMode?: 'upload' | 'view';
  userStories?: any[];
  followerStories?: any[];
  currentStoryId?: string;
}

type ViewMode = 'my-stories' | 'followers-stories';

const API_BASE = 'https://social-backend-zid2.onrender.com';

export const StoryUploadModal: React.FC<StoryUploadModalProps> = ({
  visible,
  onClose,
  onSuccess,
  initialMode = 'upload',
  userStories = [],
  followerStories = [],
  currentStoryId,
}) => {
  const [mode, setMode] = useState<'upload' | 'view'>(initialMode);
  const [viewMode, setViewMode] = useState<ViewMode>('my-stories');
  const [currentStoryIndex, setCurrentStoryIndex] = useState(0);
  const [selectedMedia, setSelectedMedia] = useState<{
    uri: string;
    type: 'image' | 'video';
  } | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isCompressing, setIsCompressing] = useState(false);
  
  // Simplified state management - only track if camera/picker is active
  const [isCameraActive, setIsCameraActive] = useState(false);
  
  const { token, user } = useAuthStore();

  // Reset states when modal closes - SIMPLIFIED
  useEffect(() => {
    console.log('🔴 Modal visibility changed:', visible);
    
    if (!visible && !isCameraActive) {
      console.log('🔴 Modal closed - resetting all states');
      setSelectedMedia(null);
      setIsUploading(false);
      setUploadProgress(0);
      setIsCompressing(false);
      setIsCameraActive(false);
      setMode(initialMode);
    }
  }, [visible, initialMode]);

  // Set initial mode when modal opens
  useEffect(() => {
    if (visible) {
      if (selectedMedia) {
        console.log('🔴 Modal opened with existing media - staying in upload mode');
        setMode('upload');
      } else {
        console.log('🔴 Modal opened - setting to initial mode:', initialMode);
        setMode(initialMode);
        
        if (initialMode === 'view' && currentStoryId) {
          const stories = viewMode === 'my-stories' ? userStories : followerStories;
          const index = stories.findIndex(story => story.id === currentStoryId);
          if (index !== -1) setCurrentStoryIndex(index);
        }
      }
    }
  }, [visible, initialMode, currentStoryId, selectedMedia]);

  const getCurrentStories = () => {
    return viewMode === 'my-stories' ? userStories : followerStories;
  };

  const currentStories = getCurrentStories();

  const requestPermissions = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(
        'Permission Required',
        'Sorry, we need camera roll permissions to upload stories!'
      );
      return false;
    }
    return true;
  };

  const requestCameraPermissions = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(
        'Permission Required',
        'Sorry, we need camera permissions to take photos!'
      );
      return false;
    }
    return true;
  };

  const pickImage = async () => {
    const hasPermission = await requestPermissions();
    if (!hasPermission) return;

    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [9, 16],
        quality: 0.8,
      });

      if (!result.canceled && result.assets?.[0]) {
        console.log('🔴 Image picked from gallery:', result.assets[0].uri);
        setSelectedMedia({
          uri: result.assets[0].uri,
          type: 'image'
        });
        setMode('upload'); // Ensure we're in upload mode
      }
    } catch (error) {
      console.error('Error picking image:', error);
      Alert.alert('Error', 'Failed to select image');
    }
  };

  const pickVideo = async () => {
    const hasPermission = await requestPermissions();
    if (!hasPermission) return;

    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Videos,
        allowsEditing: true,
        aspect: [9, 16],
        quality: 0.7,
        videoMaxDuration: 15,
        videoQuality: ImagePicker.UIImagePickerControllerQualityType.Medium,
      });

      if (!result.canceled && result.assets?.[0]) {
        console.log('🔴 Video picked from library:', result.assets[0].uri);
        setSelectedMedia({
          uri: result.assets[0].uri,
          type: 'video'
        });
        setMode('upload'); // Ensure we're in upload mode
      }
    } catch (error) {
      console.error('Error picking video:', error);
      Alert.alert('Error', 'Failed to select video');
    }
  };

  const takePhoto = async () => {
    const hasPermission = await requestCameraPermissions();
    if (!hasPermission) return;

    try {
      setIsCameraActive(true); // Mark camera as active
      
      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        aspect: [9, 16],
        quality: 0.8,
      });

      if (!result.canceled && result.assets?.[0]) {
        console.log('🔴 Photo taken with camera:', result.assets[0].uri);
        setSelectedMedia({
          uri: result.assets[0].uri,
          type: 'image'
        });
        setMode('upload'); // Ensure we're in upload mode
      }
    } catch (error) {
      console.error('Error taking photo:', error);
      Alert.alert('Error', 'Failed to take photo');
    } finally {
      setIsCameraActive(false); // Mark camera as inactive
    }
  };

  const takeVideo = async () => {
    const hasPermission = await requestCameraPermissions();
    if (!hasPermission) return;

    try {
      console.log('🔴 Starting video recording...');
      setIsCameraActive(true); // Mark camera as active BEFORE launching
      
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Videos,
        allowsEditing: true,
        aspect: [9, 16],
        quality: 0.7,
        videoMaxDuration: 15,
        videoQuality: ImagePicker.UIImagePickerControllerQualityType.Medium,
      });

      console.log('🔴 Video recording result:', result);

      if (!result.canceled && result.assets?.[0]) {
        console.log('🔴 Video recorded successfully:', result.assets[0].uri);
        
        // Set the selected media immediately
        const mediaData = {
          uri: result.assets[0].uri,
          type: 'video' as const
        };
        
        setSelectedMedia(mediaData);
        
        // Ensure we stay in upload mode
        setMode('upload');
        
        console.log('🔴 Video set in state, mode set to upload');
      } else {
        console.log('🔴 Video recording cancelled');
      }
    } catch (error) {
      console.error('🔴 Error recording video:', error);
      Alert.alert('Error', 'Failed to record video');
    } finally {
      // Always mark camera as inactive when done
      setIsCameraActive(false);
      console.log('🔴 Camera marked as inactive');
    }
  };

  const uploadStoryMedia = async () => {
    console.log('🔴 Upload button pressed - selectedMedia:', selectedMedia);
    console.log('🔴 Token exists:', !!token);
    
    if (!selectedMedia || !token) {
      console.log('🔴 Early return - missing selectedMedia or token');
      Alert.alert('Error', 'Please select media first');
      return;
    }

    console.log('🚀 Starting upload process...', { 
      type: selectedMedia.type, 
      uri: selectedMedia.uri,
      hasToken: !!token,
      tokenLength: token?.length 
    });

    setIsUploading(true);
    setUploadProgress(0);

    try {
      // Debug upload context before attempting upload
      const debugInfo = await debugUploadContext(selectedMedia.uri, token, selectedMedia.type);
      logUploadDebugInfo(debugInfo, selectedMedia.type);
      
      // Check for critical issues before upload
      if (!debugInfo.fileExists) {
        throw new Error('Selected file no longer exists. Please select a new file.');
      }
      
      if (!debugInfo.hasToken) {
        throw new Error('Authentication required. Please log in again.');
      }

      // Additional validation for video files
      if (selectedMedia.type === 'video') {
        console.log('📹 Video upload validation...');
        if (debugInfo.fileSize && debugInfo.fileSize > 100 * 1024 * 1024) { // 100MB limit
          throw new Error('Video file is too large. Please select a smaller video.');
        }
      }
      
      console.log('✅ Pre-upload validation passed. Starting upload...');
      
      // Try the improved upload method with base64 fallback
      const result = await uploadMediaBase64(
        selectedMedia.uri,
        token,
        selectedMedia.type,
        (progress) => {
          console.log(`📊 Upload progress: ${progress}%`);
          setUploadProgress(progress);
        }
      );

      console.log('📤 Upload result:', result);

      if (!result.success) {
        throw new Error(result.error || 'Upload failed');
      }

      console.log('🎉 Upload successful:', result);
      handleUploadSuccess();
    } catch (error: any) {
      console.error('Upload error:', error);
      
      let errorMessage = error.message || 'Failed to upload story';
      if (errorMessage.includes('network') || errorMessage.includes('Network')) {
        errorMessage = 'Network error - please check your connection';
      } else if (errorMessage.includes('timed out') || errorMessage.includes('timeout')) {
        errorMessage = 'Upload took too long - please try again';
      } else if (errorMessage.includes('does not exist')) {
        errorMessage = 'Selected file is no longer available - please select again';
      } else if (errorMessage.includes('token') || errorMessage.includes('auth')) {
        errorMessage = 'Authentication error - please log in again';
      }
      
      Alert.alert('Upload Failed', errorMessage, [
        { text: 'Try Again', onPress: uploadStoryMedia },
        { text: 'Cancel', style: 'cancel' },
      ]);
    } finally {
      setIsUploading(false);
    }
  };

  const handleUploadSuccess = () => {
    Alert.alert('Success', 'Story uploaded successfully!', [{
      text: 'OK',
      onPress: () => {
        setSelectedMedia(null);
        onSuccess();
        onClose();
      }
    }]);
  };

  const handlePreviousStory = () => {
    if (currentStoryIndex > 0) {
      setCurrentStoryIndex(currentStoryIndex - 1);
    } else if (viewMode === 'followers-stories' && userStories.length > 0) {
      setViewMode('my-stories');
      setCurrentStoryIndex(userStories.length - 1);
    }
  };

  const handleNextStory = () => {
    if (currentStoryIndex < currentStories.length - 1) {
      setCurrentStoryIndex(currentStoryIndex + 1);
    } else if (viewMode === 'my-stories' && followerStories.length > 0) {
      setViewMode('followers-stories');
      setCurrentStoryIndex(0);
    } else {
      onClose();
    }
  };

  const switchViewMode = (newMode: ViewMode) => {
    setViewMode(newMode);
    setCurrentStoryIndex(0);
  };

  const resetSelection = () => {
    setSelectedMedia(null);
    setMode('upload'); // Stay in upload mode to show selection options
  };

  const handleClose = () => {
    // If camera is active, don't allow close
    if (isCameraActive) {
      console.log('🔴 Close prevented - camera is active');
      return;
    }

    // If we have selected media and not uploading, ask for confirmation
    if (selectedMedia && !isUploading) {
      Alert.alert(
        'Discard Story?',
        'You have a story ready to upload. Are you sure you want to discard it?',
        [
          { text: 'Keep Editing', style: 'cancel' },
          { 
            text: 'Discard', 
            style: 'destructive',
            onPress: () => {
              setSelectedMedia(null);
              onClose();
            }
          }
        ]
      );
    } else {
      onClose();
    }
  };

  // Simplified modal close handler
  const handleModalRequestClose = () => {
    if (isCameraActive) {
      return; // Don't close if camera is active
    }
    handleClose();
  };

  const renderStoryViewer = () => {
    const currentStory = currentStories[currentStoryIndex];
    
    if (!currentStory) {
      return (
        <View style={styles.noStoriesContainer}>
          <Text style={styles.noStoriesText}>No stories available</Text>
        </View>
      );
    }

    return (
      <View style={styles.storyViewerContainer}>
        <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
        
        <View style={styles.progressContainer}>
          {currentStories.map((_, index) => (
            <View
              key={index}
              style={[
                styles.progressBar,
                {
                  backgroundColor: index <= currentStoryIndex 
                    ? Colors.dark.primary 
                    : 'rgba(255, 255, 255, 0.3)',
                }
              ]}
            />
          ))}
        </View>

        <View style={styles.storyHeader}>
          <View style={styles.storyUserInfo}>
            <Image 
              source={{ uri: currentStory.user?.avatar || user?.avatar }} 
              style={styles.storyUserAvatar}
            />
            <Text style={styles.storyUserName}>
              {viewMode === 'my-stories' ? 'Your Story' : currentStory.user?.name}
            </Text>
            <Text style={styles.storyTime}>
              {currentStory.time || '2h'}
            </Text>
          </View>
          <TouchableOpacity onPress={handleClose} style={styles.closeButton}>
            <X size={24} color="#fff" />
          </TouchableOpacity>
        </View>

        <View style={styles.storyContent}>
          {currentStory.type === 'image' ? (
            <Image 
              source={{ uri: currentStory.mediaUrl }} 
              style={styles.storyImage}
              resizeMode="cover"
            />
          ) : (
            <View style={styles.storyVideo}>
              <VideoIcon size={48} color="#fff" />
              <Text style={styles.videoText}>Video Story</Text>
            </View>
          )}
        </View>

        <TouchableOpacity 
          style={styles.leftTouchArea} 
          onPress={handlePreviousStory}
          activeOpacity={0.7}
        />
        <TouchableOpacity 
          style={styles.rightTouchArea} 
          onPress={handleNextStory}
          activeOpacity={0.7}
        />

        <View style={styles.viewModeToggle}>
          <TouchableOpacity
            style={[
              styles.viewModeButton,
              viewMode === 'my-stories' && styles.viewModeButtonActive
            ]}
            onPress={() => switchViewMode('my-stories')}
          >
            <User size={16} color={viewMode === 'my-stories' ? Colors.dark.background : '#fff'} />
            <Text style={[
              styles.viewModeText,
              viewMode === 'my-stories' && styles.viewModeTextActive
            ]}>
              My Stories
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.viewModeButton,
              viewMode === 'followers-stories' && styles.viewModeButtonActive
            ]}
            onPress={() => switchViewMode('followers-stories')}
          >
            <Users size={16} color={viewMode === 'followers-stories' ? Colors.dark.background : '#fff'} />
            <Text style={[
              styles.viewModeText,
              viewMode === 'followers-stories' && styles.viewModeTextActive
            ]}>
              Following
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const renderUploadInterface = () => (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={handleClose} style={styles.closeButton}>
          <X size={24} color={Colors.dark.text} />
        </TouchableOpacity>
        <Text style={styles.title}>Create Story</Text>
        <View style={styles.placeholder} />
      </View>

      {!selectedMedia ? (
        <View style={styles.selectionContainer}>
          <Text style={styles.subtitle}>Share a moment with your story</Text>
          
          <View style={styles.mediaOptions}>
            <View style={styles.mediaSection}>
              <Text style={styles.sectionTitle}>Create</Text>
              <TouchableOpacity style={styles.optionButton} onPress={takePhoto}>
                <View style={styles.optionIcon}>
                  <Camera size={24} color={Colors.dark.primary} />
                </View>
                <Text style={styles.optionText}>Camera</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.optionButton} onPress={takeVideo}>
                <View style={styles.optionIcon}>
                  <VideoIcon size={24} color={Colors.dark.primary} />
                </View>
                <Text style={styles.optionText}>Record Video</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.mediaSection}>
              <Text style={styles.sectionTitle}>Select</Text>
              <TouchableOpacity style={styles.optionButton} onPress={pickImage}>
                <View style={styles.optionIcon}>
                  <ImageIcon size={24} color={Colors.dark.primary} />
                </View>
                <Text style={styles.optionText}>Photo Library</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.optionButton} onPress={pickVideo}>
                <View style={styles.optionIcon}>
                  <VideoIcon size={24} color={Colors.dark.primary} />
                </View>
                <Text style={styles.optionText}>Video Library</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      ) : (
        <View style={styles.previewContainer}>
          {console.log('🔴 Rendering preview - selectedMedia:', selectedMedia)}
          {selectedMedia.type === 'image' ? (
            <Image 
              source={{ uri: selectedMedia.uri }} 
              style={styles.previewImage} 
              resizeMode="contain"
            />
          ) : (
            <View style={styles.videoPreview}>
              <VideoIcon size={48} color={Colors.dark.textSecondary} />
              <Text style={styles.videoPreviewText}>Video Selected</Text>
              <Text style={styles.videoPreviewSubtext}>
                {isCompressing ? 'Compressing...' : 'Ready to upload'}
              </Text>
            </View>
          )}
          
          {(isUploading || isCompressing) && (
            <View style={styles.progressBarContainer}>
              <View style={[
                styles.progressBar,
                { width: `${uploadProgress}%` }
              ]} />
              <Text style={styles.progressText}>
                {isCompressing ? 'Compressing...' : `Uploading... ${uploadProgress}%`}
              </Text>
            </View>
          )}
          
          <View style={styles.previewActions}>
            <TouchableOpacity 
              style={styles.actionButton} 
              onPress={resetSelection}
              disabled={isUploading || isCompressing}
            >
              <Text style={styles.actionButtonText}>Change</Text>
            </TouchableOpacity>
            
            <TouchableOpacity 
              style={[
                styles.uploadButton, 
                (isUploading || isCompressing) && styles.uploadButtonDisabled
              ]} 
              onPress={uploadStoryMedia}
              disabled={isUploading || isCompressing}
            >
              {isUploading || isCompressing ? (
                <ActivityIndicator color={Colors.dark.text} size="small" />
              ) : (
                <Text style={styles.uploadButtonText}>
                  {selectedMedia.type === 'video' ? 'Upload Video' : 'Upload Story'}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={handleModalRequestClose}
    >
      {console.log('🔴 Rendering modal - mode:', mode, 'selectedMedia:', !!selectedMedia, 'isCameraActive:', isCameraActive)}
      {mode === 'view' && !selectedMedia ? renderStoryViewer() : renderUploadInterface()}
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.dark.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 60,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.dark.border,
  },
  closeButton: {
    padding: 8,
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
    color: Colors.dark.text,
  },
  placeholder: {
    width: 40,
  },
  selectionContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  subtitle: {
    fontSize: 16,
    color: Colors.dark.textSecondary,
    marginBottom: 40,
    textAlign: 'center',
  },
  mediaOptions: {
    width: '100%',
  },
  mediaSection: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.dark.text,
    marginBottom: 12,
    textAlign: 'center',
  },
  optionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.dark.surface,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
    marginBottom: 12,
    width: '100%',
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  optionIcon: {
    marginRight: 12,
  },
  optionText: {
    fontSize: 14,
    color: Colors.dark.text,
    fontWeight: '500',
  },
  previewContainer: {
    flex: 1,
    padding: 16,
  },
  previewImage: {
    width: '100%',
    height: 400,
    borderRadius: 12,
    marginBottom: 24,
  },
  videoPreview: {
    width: '100%',
    height: 400,
    borderRadius: 12,
    marginBottom: 24,
    backgroundColor: Colors.dark.surface,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  videoPreviewText: {
    fontSize: 18,
    fontWeight: '600',
    color: Colors.dark.text,
    marginTop: 12,
  },
  videoPreviewSubtext: {
    fontSize: 14,
    color: Colors.dark.textSecondary,
    marginTop: 4,
  },
  progressBarContainer: {
    width: '100%',
    height: 20,
    backgroundColor: Colors.dark.surface,
    borderRadius: 10,
    marginBottom: 16,
    overflow: 'hidden',
  },
  progressBar: {
    height: '100%',
    backgroundColor: Colors.dark.primary,
    borderRadius: 10,
  },
  progressText: {
    position: 'absolute',
    width: '100%',
    textAlign: 'center',
    color: Colors.dark.text,
    fontSize: 12,
    lineHeight: 20,
  },
  previewActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 16,
  },
  actionButton: {
    flex: 1,
    backgroundColor: Colors.dark.surface,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  actionButtonText: {
    color: Colors.dark.text,
    fontSize: 16,
    fontWeight: '500',
  },
  uploadButton: {
    flex: 2,
    backgroundColor: Colors.dark.primary,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  uploadButtonDisabled: {
    opacity: 0.6,
  },
  uploadButtonText: {
    color: Colors.dark.text,
    fontSize: 16,
    fontWeight: '600',
  },
  storyViewerContainer: {
    flex: 1,
    backgroundColor: '#000',
  },
  progressContainer: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingTop: 50,
    gap: 4,
    zIndex: 10,
  },
  storyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    zIndex: 10,
  },
  storyUserInfo: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  storyUserAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    marginRight: 12,
  },
  storyUserName: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
    marginRight: 8,
  },
  storyTime: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 12,
  },
  storyContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  storyImage: {
    width: screenWidth,
    height: screenHeight,
    position: 'absolute',
    top: 0,
    left: 0,
  },
  storyVideo: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  videoText: {
    color: '#fff',
    fontSize: 16,
    marginTop: 12,
  },
  leftTouchArea: {
    position: 'absolute',
    left: 0,
    top: 100,
    bottom: 100,
    width: screenWidth * 0.3,
    zIndex: 5,
  },
  rightTouchArea: {
    position: 'absolute',
    right: 0,
    top: 100,
    bottom: 100,
    width: screenWidth * 0.3,
    zIndex: 5,
  },
  viewModeToggle: {
    position: 'absolute',
    bottom: 50,
    left: 16,
    right: 16,
    flexDirection: 'row',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    borderRadius: 25,
    padding: 4,
  },
  viewModeButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 20,
  },
  viewModeButtonActive: {
    backgroundColor: Colors.dark.primary,
  },
  viewModeText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '500',
    marginLeft: 6,
  },
  viewModeTextActive: {
    color: Colors.dark.background,
  },
  noStoriesContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  noStoriesText: {
    color: '#fff',
    fontSize: 16,
  },
});

export default StoryUploadModal;