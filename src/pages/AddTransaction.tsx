
import React from 'react';
import Layout from '@/components/Layout';
import TransactionForm from '@/components/TransactionForm';
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { parseTransactionParams } from '@/lib/transactionDeepLink';

const AddTransaction = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialValues = React.useMemo(() => parseTransactionParams(searchParams), [searchParams]);
  
  return (
    <Layout>
      <div className="pt-6 pb-20">
        <div className="flex items-center mb-6">
          <Button 
            variant="ghost" 
            size="icon" 
            onClick={() => navigate('/')}
            className="mr-2"
          >
            <ArrowLeft size={20} />
          </Button>
          <h1 className="text-2xl font-bold">Add Transaction</h1>
        </div>
        <TransactionForm initialValues={initialValues} />
      </div>
    </Layout>
  );
};

export default AddTransaction;
