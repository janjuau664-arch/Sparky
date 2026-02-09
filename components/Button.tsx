
import React from 'react';

interface ButtonProps {
  children: React.ReactNode;
  onClick?: () => void;
  className?: string;
  variant?: 'primary' | 'secondary' | 'success' | 'danger';
  disabled?: boolean;
}

const Button: React.FC<ButtonProps> = ({ children, onClick, className = '', variant = 'primary', disabled }) => {
  const baseStyles = "px-8 py-4 rounded-3xl font-bold text-xl transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed shadow-lg border-b-8";
  
  const variants = {
    primary: "bg-yellow-400 hover:bg-yellow-300 text-yellow-900 border-yellow-600",
    secondary: "bg-blue-400 hover:bg-blue-300 text-blue-900 border-blue-600",
    success: "bg-green-400 hover:bg-green-300 text-green-900 border-green-600",
    danger: "bg-red-400 hover:bg-red-300 text-red-900 border-red-600",
  };

  return (
    <button 
      onClick={onClick} 
      disabled={disabled}
      className={`${baseStyles} ${variants[variant]} ${className}`}
    >
      {children}
    </button>
  );
};

export default Button;
