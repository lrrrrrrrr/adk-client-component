import React, { useState, useRef, useEffect, type KeyboardEvent } from 'react';
import { Send, Loader2, Mic, MicOff } from 'lucide-react';
import { useChatStore } from '../../store/chatStore';
import { useSpeechRecognition } from '../../hooks/useSpeechRecognition';
import { clsx } from 'clsx';

interface ChatInputProps {
  onSendMessage: (message: string) => void;
}

export function ChatInput({ onSendMessage }: ChatInputProps) {
  const [input, setInput] = useState('');
  const isLoading = useChatStore((state) => state.isLoading);
  const isStreaming = useChatStore((state) => state.isStreaming);
  const enableVoiceInput = useChatStore((state) => state.config.enableVoiceInput ?? true);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const isDisabled = isLoading || isStreaming;

  // Speech recognition
  const {
    isListening,
    isSupported: isSpeechSupported,
    transcript,
    interimTranscript,
    error: speechError,
    startListening,
    stopListening,
    resetTranscript,
  } = useSpeechRecognition({
    language: 'en-US',
    continuous: false,
    interimResults: true,
  });

  // Append transcript to input when speech recognition completes
  useEffect(() => {
    if (transcript) {
      setInput((prev) => {
        const newValue = prev ? `${prev} ${transcript}` : transcript;
        return newValue;
      });
      resetTranscript();
      // Focus the textarea after speech input
      textareaRef.current?.focus();
    }
  }, [transcript, resetTranscript]);

  // Adjust textarea height when input changes
  useEffect(() => {
    adjustTextareaHeight();
  }, [input]);

  const handleToggleSpeech = () => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  };

  const handleSubmit = () => {
    const message = input.trim();
    if (message && !isDisabled) {
      onSendMessage(message);
      setInput('');
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const adjustTextareaHeight = () => {
    const textarea = textareaRef.current;
    if (textarea) {
      textarea.style.height = 'auto';
      textarea.style.height = `${Math.min(textarea.scrollHeight, 120)}px`;
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    adjustTextareaHeight();
  };

  const showVoiceInput = enableVoiceInput && isSpeechSupported;

  useEffect(() => {
    if (!showVoiceInput && isListening) {
      stopListening();
    }
  }, [showVoiceInput, isListening, stopListening]);

  // Display text including interim results while listening
  const displayValue = isListening && interimTranscript 
    ? (input ? `${input} ${interimTranscript}` : interimTranscript)
    : input;

  return (
    <div className="border-t border-gray-100 p-6 bg-gradient-to-t from-gray-50 to-white">
      {/* Speech error message */}
      {speechError && (
        <div className="mb-3 px-3 py-2 bg-red-50 border border-red-200 rounded-xl text-xs text-red-600">
          {speechError}
        </div>
      )}

      <form onSubmit={(e) => { e.preventDefault(); handleSubmit(); }} className="flex gap-3">
        <div className="flex-1 relative" style={{ position: 'relative' }}>
          <textarea
            ref={textareaRef}
            value={displayValue}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            placeholder={isListening ? "Listening..." : "Type your message..."}
            disabled={isDisabled}
            rows={1}
            aria-label="Message input"
            aria-describedby="input-hint"
            className={clsx(
              'w-full resize-none rounded-2xl border-0 bg-gray-100 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:shadow-lg disabled:opacity-50 transition-all duration-200',
              'min-h-[52px] max-h-32 text-gray-900 placeholder-gray-500',
              isListening && 'ring-2 ring-red-400/50 bg-red-50/30'
            )}
            style={{
              paddingLeft: '24px',
              paddingRight: showVoiceInput ? '120px' : '80px',
              paddingTop: '16px',
              paddingBottom: '16px',
            }}
          />

          {/* Voice input button */}
          {showVoiceInput && (
            <button
              type="button"
              onClick={handleToggleSpeech}
              disabled={isDisabled}
              className={clsx(
                'p-2.5 rounded-xl transition-all duration-200',
                isListening
                  ? 'bg-red-500 text-white animate-pulse hover:bg-red-600'
                  : 'text-gray-500 hover:text-gray-700 hover:bg-gray-200',
                isDisabled && 'opacity-50 cursor-not-allowed'
              )}
              style={{
                position: 'absolute',
                right: '52px',
                top: '50%',
                transform: 'translateY(-50%)',
              }}
              title={isListening ? 'Stop listening' : 'Start voice input'}
              aria-label={isListening ? 'Stop listening' : 'Start voice input'}
            >
              {isListening ? <MicOff size={18} /> : <Mic size={18} />}
            </button>
          )}

          {/* Send button */}
          <button
            type="submit"
            disabled={!input.trim() || isDisabled}
            className={clsx(
              'p-2.5 rounded-xl transition-all duration-200 shadow-sm',
              input.trim() && !isDisabled
                ? 'bg-gradient-to-r from-blue-600 to-blue-700 text-white hover:from-blue-700 hover:to-blue-800 hover:shadow-md'
                : 'text-gray-400 bg-gray-200'
            )}
            style={{
              position: 'absolute',
              right: '8px',
              top: '50%',
              transform: 'translateY(-50%)',
            }}
          >
            {isLoading || isStreaming ? (
              <Loader2 size={18} className="animate-spin" />
            ) : (
              <Send size={18} />
            )}
          </button>
        </div>
      </form>
      <p id="input-hint" className="text-xs text-gray-400 mt-3 text-center font-medium">
        Press <kbd className="px-1.5 py-0.5 bg-gray-200 rounded text-gray-600">Enter</kbd> to send
        {showVoiceInput && (
          <>, <kbd className="px-1.5 py-0.5 bg-gray-200 rounded text-gray-600">🎤</kbd> for voice</>
        )}
      </p>
      <p className="sr-only">
        Press Enter to send message, Shift+Enter for new line{showVoiceInput && ', click microphone for voice input'}
      </p>
    </div>
  );
}
